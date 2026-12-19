import { ANTHROPIC_MODELS } from '../src/chat/anthropicCatalog';
import { readBody, sendJson, type Middleware } from './http';

/** Curated Anthropic chat. ANTHROPIC_API_KEY stays in the server process. */
export function createAnthropicMiddleware(): Middleware {
  const apiKey = (): string | null => {
    const key = (process.env.ANTHROPIC_API_KEY || '').trim();
    return key || null;
  };

  return (req, res, next) => {
    const url = req.url?.split('?')[0];
    if (url !== '/api/anthropic/models' && url !== '/api/anthropic/chat') {
      next();
      return;
    }

    const key = apiKey();
    if (!key) {
      sendJson(res, 503, {
        error: 'Set ANTHROPIC_API_KEY, then restart the service.',
      });
      return;
    }

    if (url === '/api/anthropic/models' && req.method === 'GET') {
      sendJson(res, 200, { models: ANTHROPIC_MODELS });
      return;
    }

    if (url !== '/api/anthropic/chat' || req.method !== 'POST') {
      next();
      return;
    }

    void (async () => {
      try {
        const payload = JSON.parse(await readBody(req, 500_000)) as {
          modelId?: string;
          system?: string;
          messages?: { role?: string; content?: string }[];
        };
        const modelId = payload.modelId ?? '';
        if (!ANTHROPIC_MODELS.some((model) => model.id === modelId)) {
          sendJson(res, 400, { error: 'That Anthropic model is not in the curated list.' });
          return;
        }
        const messages = (payload.messages ?? [])
          .filter((entry) => entry.role === 'user' || entry.role === 'assistant')
          .map((entry) => ({
            role: entry.role as 'user' | 'assistant',
            content: String(entry.content ?? ''),
          }));
        if (messages.length === 0) {
          sendJson(res, 400, { error: 'Anthropic needs at least one message.' });
          return;
        }

        const response = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-api-key': key,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: modelId,
            // Large POV imports need headroom: Sonnet can spend thousands of
            // tokens on thinking before the JSON, and 4k truncated mid-object.
            max_tokens: 16384,
            system: payload.system || undefined,
            messages,
          }),
        });
        const data = (await response.json()) as {
          content?: { type?: string; text?: string }[];
          usage?: { input_tokens?: number; output_tokens?: number };
          error?: { message?: string };
        };
        if (!response.ok) {
          sendJson(res, 502, {
            error: data.error?.message || `Anthropic error (${response.status}).`,
          });
          return;
        }
        const text = (data.content ?? [])
          .filter((block) => block.type === 'text')
          .map((block) => block.text ?? '')
          .join('');
        sendJson(res, 200, {
          text,
          inputTokens: data.usage?.input_tokens,
          outputTokens: data.usage?.output_tokens,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Anthropic request failed.';
        sendJson(res, 502, { error: message });
      }
    })();
  };
}
