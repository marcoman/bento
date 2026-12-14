import { Diagram } from '../types';
import {
  ANTHROPIC_MODELS,
  type AnthropicModel,
  anthropicModelId,
  anthropicPickerValue,
} from './anthropicCatalog';
import {
  BEDROCK_MODELS,
  type BedrockModel,
  bedrockModelId,
  bedrockPickerValue,
  stripThinking,
} from './bedrockCatalog';
import { buildSystemPrompt, buildTurnContext } from './prompt';
import { parseAndSanitizeChatResponse } from './sanitize';

export interface LlmCallMetrics {
  timestamp: string;
  provider: string;
  model: string;
  status: 'ok' | 'error';
  totalMs: number;
  loadMs?: number;
  tokensIn?: number;
  tokensOut?: number;
  tokensPerSec?: number;
  promptChars: number;
  responseChars?: number;
  stageCount?: number;
  error?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  /** Snapshot of the diagram before this assistant turn applied changes (for 1-click Undo). */
  previousDiagram?: Diagram;
  undone?: boolean;
  metrics?: LlmCallMetrics;
}

export interface ChatProvider {
  readonly name: string;
  listModels(): Promise<string[]>;
  sendMessage(args: {
    model: string;
    history: ChatMessage[];
    userPrompt: string;
    currentDiagram: Diagram;
    captureTranscript?: boolean;
  }): Promise<{ reply: string; diagram: Diagram; metrics: LlmCallMetrics }>;
}

async function persistPerfMetric(metrics: LlmCallMetrics): Promise<void> {
  try {
    await fetch('/api/llm-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(metrics),
    });
  } catch {
    // Non-fatal if running outside dev server
  }
}

async function persistTranscript(record: Record<string, unknown>): Promise<void> {
  try {
    await fetch('/api/llm-transcript', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    });
  } catch {
    // Non-fatal if running outside dev server
  }
}

interface OllamaChatResponse {
  message?: { content?: string };
  prompt_eval_count?: number;
  eval_count?: number;
  eval_duration?: number; // nanoseconds
  load_duration?: number; // nanoseconds
}

export interface ChatModelChoice {
  /** Value stored in the picker. Ollama uses the model name. Bedrock/Anthropic use a prefix. */
  id: string;
  label: string;
}

/**
 * Ollama models, then curated Bedrock and Anthropic lists when the env has credentials.
 * Any side can be missing. The caller only needs a non-empty list.
 */
export async function listChatModels(): Promise<ChatModelChoice[]> {
  const choices: ChatModelChoice[] = [];

  try {
    const local = await ollamaProvider.listModels();
    for (const name of local) {
      choices.push({ id: name, label: `${ollamaProvider.name}: ${name}` });
    }
  } catch {
    // Ollama is optional. Cloud providers can still answer.
  }

  try {
    const res = await fetch('/api/bedrock/models');
    if (res.ok) {
      const data = (await res.json()) as { models?: BedrockModel[] };
      for (const model of data.models ?? []) {
        if (!BEDROCK_MODELS.some((known) => known.id === model.id)) continue;
        choices.push({
          id: bedrockPickerValue(model.id),
          label: `Bedrock: ${model.label}`,
        });
      }
    }
  } catch {
    // Dev server has no AWS credentials, or this isn't the Vite server.
  }

  try {
    const res = await fetch('/api/anthropic/models');
    if (res.ok) {
      const data = (await res.json()) as { models?: AnthropicModel[] };
      for (const model of data.models ?? []) {
        if (!ANTHROPIC_MODELS.some((known) => known.id === model.id)) continue;
        choices.push({
          id: anthropicPickerValue(model.id),
          label: `Anthropic: ${model.label}`,
        });
      }
    }
  } catch {
    // Dev server has no ANTHROPIC_API_KEY, or this isn't the Vite server.
  }

  return choices;
}

/**
 * Local Ollama via the Vite proxy, plus curated Bedrock and Anthropic lists.
 * The browser never sees cloud credentials. The dev server reads them from the environment.
 */
export const ollamaProvider: ChatProvider = {
  name: 'Ollama (Local)',

  async listModels(): Promise<string[]> {
    const res = await fetch('/api/ollama/api/tags');
    if (!res.ok) {
      throw new Error(`Ollama returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as { models?: { name: string }[] };
    const names = (data.models ?? []).map((m) => m.name);

    // Filter out non-chat models (embeddings, audio/custom models like clef-flash, phonon)
    // by inspecting each model's capabilities via Ollama's /api/show endpoint.
    const checked = await Promise.all(
      names.map(async (name) => {
        try {
          const showRes = await fetch('/api/ollama/api/show', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name }),
          });
          if (!showRes.ok) return name;
          const info = (await showRes.json()) as { capabilities?: string[] };
          if (Array.isArray(info.capabilities)) {
            const supportsChat =
              info.capabilities.includes('completion') &&
              !info.capabilities.includes('embedding');
            return supportsChat ? name : null;
          }
          return name;
        } catch {
          return name;
        }
      })
    );

    return checked.filter((n): n is string => Boolean(n));
  },

  async sendMessage({ model, history, userPrompt, currentDiagram, captureTranscript }) {
    const messages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
      { role: 'system', content: buildSystemPrompt() },
    ];

    for (const msg of history.slice(-6)) {
      messages.push({ role: msg.role, content: msg.content });
    }

    messages.push({
      role: 'user',
      content: buildTurnContext(currentDiagram, userPrompt),
    });

    const promptChars = messages.reduce((sum, m) => sum + m.content.length, 0);
    const startedAt = performance.now();
    const bedrockId = bedrockModelId(model);
    const anthropicId = anthropicModelId(model);
    const providerName = bedrockId ? 'Bedrock' : anthropicId ? 'Anthropic' : this.name;
    const systemPrompt = messages.find((entry) => entry.role === 'system')?.content ?? '';
    const turnMessages = messages
      .filter((entry) => entry.role !== 'system')
      .map((entry) => ({ role: entry.role, content: entry.content }));

    console.info(
      `[bento:llm] START provider="${providerName}" model="${model}" promptChars=${promptChars}`
    );

    try {
      let rawContent = '';
      let tokensIn: number | undefined;
      let tokensOut: number | undefined;
      let tokensPerSec: number | undefined;
      let loadMs: number | undefined;

      if (bedrockId) {
        const res = await fetch('/api/bedrock/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            modelId: bedrockId,
            system: systemPrompt,
            messages: turnMessages,
          }),
        });
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          let message = errText;
          try {
            const parsed = JSON.parse(errText) as { error?: string };
            if (parsed.error) message = parsed.error;
          } catch {
            // The server sent plain text.
          }
          throw new Error(message || `Bedrock error (${res.status}).`);
        }
        const data = (await res.json()) as {
          text?: string;
          inputTokens?: number;
          outputTokens?: number;
        };
        rawContent = stripThinking(data.text ?? '');
        tokensIn = data.inputTokens;
        tokensOut = data.outputTokens;
      } else if (anthropicId) {
        const res = await fetch('/api/anthropic/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            modelId: anthropicId,
            system: systemPrompt,
            messages: turnMessages,
          }),
        });
        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          let message = errText;
          try {
            const parsed = JSON.parse(errText) as { error?: string };
            if (parsed.error) message = parsed.error;
          } catch {
            // The server sent plain text.
          }
          throw new Error(message || `Anthropic error (${res.status}).`);
        }
        const data = (await res.json()) as {
          text?: string;
          inputTokens?: number;
          outputTokens?: number;
        };
        rawContent = data.text ?? '';
        tokensIn = data.inputTokens;
        tokensOut = data.outputTokens;
      } else {
        const res = await fetch('/api/ollama/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            messages,
            format: 'json',
            stream: false,
            options: {
              temperature: 0.2,
            },
          }),
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw new Error(
            `Ollama error (${res.status}): ${errText || 'Check that Ollama is running and the model is pulled.'}`
          );
        }

        const data = (await res.json()) as OllamaChatResponse;
        rawContent = data.message?.content ?? '';
        loadMs =
          typeof data.load_duration === 'number'
            ? Math.round(data.load_duration / 1e6)
            : undefined;
        tokensIn = data.prompt_eval_count;
        tokensOut = data.eval_count;
        tokensPerSec =
          typeof tokensOut === 'number' &&
          typeof data.eval_duration === 'number' &&
          data.eval_duration > 0
            ? Math.round((tokensOut / (data.eval_duration / 1e9)) * 10) / 10
            : undefined;
      }

      if (!rawContent) {
        throw new Error(`${providerName} returned an empty response.`);
      }

      const parsed = parseAndSanitizeChatResponse(rawContent, currentDiagram);
      const totalMs = Math.round(performance.now() - startedAt);
      if (
        tokensPerSec === undefined &&
        typeof tokensOut === 'number' &&
        tokensOut > 0 &&
        totalMs > 0
      ) {
        tokensPerSec = Math.round((tokensOut / (totalMs / 1000)) * 10) / 10;
      }

      const metrics: LlmCallMetrics = {
        timestamp: new Date().toISOString(),
        provider: providerName,
        model,
        status: 'ok',
        totalMs,
        loadMs,
        tokensIn,
        tokensOut,
        tokensPerSec,
        promptChars,
        responseChars: rawContent.length,
        stageCount: parsed.diagram.stages.length,
      };

      console.info(
        `[bento:llm] FINISH status=ok model="${model}" totalMs=${totalMs} loadMs=${loadMs ?? '-'} tokensIn=${tokensIn ?? '-'} tokensOut=${tokensOut ?? '-'} tok/s=${tokensPerSec ?? '-'}`
      );
      void persistPerfMetric(metrics);
      if (captureTranscript) {
        void persistTranscript({
          timestamp: metrics.timestamp,
          model,
          status: 'ok',
          userPrompt,
          messages,
          rawReply: rawContent,
          metrics,
        });
      }

      return { ...parsed, metrics };
    } catch (err) {
      const totalMs = Math.round(performance.now() - startedAt);
      const errorMessage = err instanceof Error ? err.message : String(err);
      const metrics: LlmCallMetrics = {
        timestamp: new Date().toISOString(),
        provider: providerName,
        model,
        status: 'error',
        totalMs,
        promptChars,
        error: errorMessage,
      };
      console.error(
        `[bento:llm] FINISH status=error model="${model}" totalMs=${totalMs} error="${errorMessage}"`
      );
      void persistPerfMetric(metrics);
      if (captureTranscript) {
        void persistTranscript({
          timestamp: metrics.timestamp,
          model,
          status: 'error',
          userPrompt,
          messages,
          error: errorMessage,
          metrics,
        });
      }
      throw err;
    }
  },
};
