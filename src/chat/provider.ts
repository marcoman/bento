import { Diagram } from '../types';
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

/**
 * Local Ollama provider via Vite dev proxy (/api/ollama -> http://127.0.0.1:11434).
 *
 * TODO: Add AWS Bedrock provider (Converse API via a small backend /api/bedrock/chat route)
 * implementing this same ChatProvider interface so switching models requires zero UI changes.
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

    console.info(
      `[bento:llm] START provider="${this.name}" model="${model}" promptChars=${promptChars}`
    );

    try {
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
      const rawContent = data.message?.content ?? '';
      if (!rawContent) {
        throw new Error('Ollama returned an empty response.');
      }

      const parsed = parseAndSanitizeChatResponse(rawContent, currentDiagram);
      const totalMs = Math.round(performance.now() - startedAt);
      const loadMs =
        typeof data.load_duration === 'number'
          ? Math.round(data.load_duration / 1e6)
          : undefined;
      const tokensIn = data.prompt_eval_count;
      const tokensOut = data.eval_count;
      const tokensPerSec =
        typeof tokensOut === 'number' &&
        typeof data.eval_duration === 'number' &&
        data.eval_duration > 0
          ? Math.round((tokensOut / (data.eval_duration / 1e9)) * 10) / 10
          : undefined;

      const metrics: LlmCallMetrics = {
        timestamp: new Date().toISOString(),
        provider: this.name,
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
        provider: this.name,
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
