import fs from 'node:fs';
import path from 'node:path';
import {
  BedrockRuntimeClient,
  ConverseCommand,
} from '@aws-sdk/client-bedrock-runtime';
import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { ANTHROPIC_MODELS } from './src/chat/anthropicCatalog';
import { BEDROCK_MODELS } from './src/chat/bedrockCatalog';
import { parseUiState, serializeUiState } from './src/ui/panels';
import { writeAboutMeta } from './scripts/aboutMeta.mjs';
import { localAuth } from './server/auth/plugin';
import { getDataDir } from './server/dataDir';

const aboutFallback = JSON.parse(
  fs.readFileSync(path.resolve('src/data/about.fallback.json'), 'utf8')
) as {
  commit: string;
  dirty: boolean;
  commits: { hash: string; date: string; subject: string }[];
};
const aboutMeta = writeAboutMeta(aboutFallback);

/** Bake About commit metadata into the client bundle and refresh generated JSON. */
function aboutInfo(): Plugin {
  return {
    name: 'bento-about',
    buildStart() {
      writeAboutMeta(aboutFallback);
    },
  };
}

/** Serve reference/icons from this repo, in dev and in the built app. */
function referenceIcons(): Plugin {
  const sourceDir = path.resolve('reference/icons');

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const raw = req.url?.split('?')[0] ?? '';
    if (!raw.startsWith('/reference/icons/')) {
      next();
      return;
    }
    const name = path.basename(decodeURIComponent(raw));
    if (!name.endsWith('.svg')) {
      next();
      return;
    }
    const file = path.join(sourceDir, name);
    if (!file.startsWith(`${sourceDir}${path.sep}`) || !fs.existsSync(file)) {
      next();
      return;
    }
    res.setHeader('Content-Type', 'image/svg+xml');
    fs.createReadStream(file).pipe(res);
  };

  return {
    name: 'reference-icons',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
    generateBundle() {
      if (!fs.existsSync(sourceDir)) return;
      for (const name of fs.readdirSync(sourceDir)) {
        if (!name.endsWith('.svg')) continue;
        this.emitFile({
          type: 'asset',
          fileName: `reference/icons/${name}`,
          source: fs.readFileSync(path.join(sourceDir, name)),
        });
      }
    },
  };
}

/** Append LLM performance metrics to logs/llm-perf.jsonl during local dev. */
function llmPerfLogger(): Plugin {
  const logDir = path.resolve('logs');
  const perfFile = path.join(logDir, 'llm-perf.jsonl');
  const transcriptFile = path.join(logDir, 'llm-transcripts.jsonl');

  const routes: Record<string, string> = {
    '/api/llm-log': perfFile,
    '/api/llm-transcript': transcriptFile,
  };

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const target = req.url ? routes[req.url] : undefined;
    if (!target || req.method !== 'POST') {
      next();
      return;
    }
    let body = '';
    req.on('data', (chunk) => {
      body += String(chunk);
    });
    req.on('end', () => {
      try {
        const record = JSON.parse(body) as Record<string, unknown>;
        fs.mkdirSync(logDir, { recursive: true });
        fs.appendFileSync(target, JSON.stringify(record) + '\n', 'utf8');
        res.statusCode = 204;
        res.end();
      } catch (err) {
        res.statusCode = 400;
        res.end(err instanceof Error ? err.message : 'Invalid JSON');
      }
    });
  };

  return {
    name: 'llm-perf-logger',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

/** Read and write ui.json under BENTO_DATA_DIR. The browser cannot touch the repo itself. */
function uiStateFile(): Plugin {
  const file = path.join(getDataDir(), 'ui.json');

  const send = (res: Connect.ServerResponse, body: string): void => {
    res.setHeader('Content-Type', 'application/json');
    res.end(body);
  };

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const url = req.url?.split('?')[0];
    if (url !== '/api/ui') {
      next();
      return;
    }
    if (req.method === 'GET') {
      let text = '{"collapsed":[]}';
      try {
        text = fs.readFileSync(file, 'utf8');
      } catch {
        // No file yet. Every section stays open.
      }
      try {
        send(res, serializeUiState(parseUiState(JSON.parse(text))));
      } catch {
        send(res, serializeUiState(parseUiState(null)));
      }
      return;
    }
    if (req.method === 'PUT') {
      let body = '';
      req.on('data', (chunk: Buffer | string) => {
        body += String(chunk);
        if (body.length > 8000) req.destroy();
      });
      req.on('end', () => {
        try {
          const state = parseUiState(JSON.parse(body));
          fs.mkdirSync(path.dirname(file), { recursive: true });
          const text = serializeUiState(state);
          fs.writeFileSync(file, text);
          send(res, text);
        } catch {
          res.statusCode = 400;
          send(res, serializeUiState(parseUiState(null)));
        }
      });
      return;
    }
    next();
  };

  return {
    name: 'ui-state-file',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

function awsBedrockEnv(): {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  region: string;
} | null {
  const accessKeyId = (process.env.AWS_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY || '').trim();
  const secretAccessKey = (process.env.AWS_SECRET_ACCESS_KEY || '').trim();
  const sessionToken = (process.env.AWS_SESSION_TOKEN || '').trim() || undefined;
  const region = (process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-1').trim();
  if (!accessKeyId || !secretAccessKey) return null;
  return { accessKeyId, secretAccessKey, sessionToken, region };
}

/**
 * Curated Bedrock chat. Credentials stay in the server process.
 * Accepts long-lived keys (AWS_ACCESS_KEY / AWS_ACCESS_KEY_ID) or SSO-exported
 * temps from `aws configure export-credentials --format env` (includes
 * AWS_SESSION_TOKEN).
 */
function bedrockChat(): Plugin {
  const sendJson = (res: Connect.ServerResponse, status: number, body: unknown): void => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
  };

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const url = req.url?.split('?')[0];
    if (url !== '/api/bedrock/models' && url !== '/api/bedrock/chat') {
      next();
      return;
    }

    const creds = awsBedrockEnv();
    if (!creds) {
      sendJson(res, 503, {
        error:
          'Set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY (and AWS_SESSION_TOKEN for SSO), then restart the dev server.',
      });
      return;
    }

    if (url === '/api/bedrock/models' && req.method === 'GET') {
      sendJson(res, 200, { models: BEDROCK_MODELS });
      return;
    }

    if (url !== '/api/bedrock/chat' || req.method !== 'POST') {
      next();
      return;
    }

    let body = '';
    req.on('data', (chunk: Buffer | string) => {
      body += String(chunk);
      if (body.length > 500_000) req.destroy();
    });
    req.on('end', () => {
      void (async () => {
        try {
          const payload = JSON.parse(body) as {
            modelId?: string;
            system?: string;
            messages?: { role?: string; content?: string }[];
          };
          const modelId = payload.modelId ?? '';
          if (!BEDROCK_MODELS.some((model) => model.id === modelId)) {
            sendJson(res, 400, { error: 'That Bedrock model is not in the curated list.' });
            return;
          }
          const messages = (payload.messages ?? [])
            .filter((entry) => entry.role === 'user' || entry.role === 'assistant')
            .map((entry) => ({
              role: entry.role as 'user' | 'assistant',
              content: [{ text: String(entry.content ?? '') }],
            }));
          if (messages.length === 0) {
            sendJson(res, 400, { error: 'Bedrock needs at least one message.' });
            return;
          }

          const client = new BedrockRuntimeClient({
            region: creds.region,
            credentials: {
              accessKeyId: creds.accessKeyId,
              secretAccessKey: creds.secretAccessKey,
              ...(creds.sessionToken ? { sessionToken: creds.sessionToken } : {}),
            },
          });
          const response = await client.send(
            new ConverseCommand({
              modelId,
              system: payload.system ? [{ text: payload.system }] : undefined,
              messages,
              inferenceConfig: { maxTokens: 16384, temperature: 0.2 },
            })
          );
          const text = (response.output?.message?.content ?? [])
            .map((block) => ('text' in block ? block.text ?? '' : ''))
            .join('');
          sendJson(res, 200, {
            text,
            inputTokens: response.usage?.inputTokens,
            outputTokens: response.usage?.outputTokens,
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Bedrock request failed.';
          sendJson(res, 502, { error: message });
        }
      })();
    });
  };

  return {
    name: 'bedrock-chat',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

/**
 * Curated Anthropic chat. ANTHROPIC_API_KEY stays in the server process.
 */
function anthropicChat(): Plugin {
  const sendJson = (res: Connect.ServerResponse, status: number, body: unknown): void => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
  };

  const apiKey = (): string | null => {
    const key = (process.env.ANTHROPIC_API_KEY || '').trim();
    return key || null;
  };

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const url = req.url?.split('?')[0];
    if (url !== '/api/anthropic/models' && url !== '/api/anthropic/chat') {
      next();
      return;
    }

    const key = apiKey();
    if (!key) {
      sendJson(res, 503, {
        error: 'Set ANTHROPIC_API_KEY, then restart the dev server.',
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

    let body = '';
    req.on('data', (chunk: Buffer | string) => {
      body += String(chunk);
      if (body.length > 500_000) req.destroy();
    });
    req.on('end', () => {
      void (async () => {
        try {
          const payload = JSON.parse(body) as {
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
    });
  };

  return {
    name: 'anthropic-chat',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  define: {
    __BENTO_ABOUT__: JSON.stringify(aboutMeta),
  },
  plugins: [
    react(),
    aboutInfo(),
    referenceIcons(),
    localAuth(),
    uiStateFile(),
    llmPerfLogger(),
    bedrockChat(),
    anthropicChat(),
  ],
  server: {
    proxy: {
      '/api/ollama': {
        target: 'http://127.0.0.1:11434',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/ollama/, ''),
      },
    },
  },
});
