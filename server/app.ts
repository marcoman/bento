import path from 'node:path';
import { createAnthropicMiddleware } from './anthropic';
import { createAuthMiddleware } from './auth/middleware';
import { createBedrockMiddleware } from './bedrock';
import { runMiddleware, type Middleware } from './http';
import { createLlmLogMiddleware } from './llmLog';
import { createOllamaMiddleware } from './ollama';
import { createStaticMiddleware } from './static';
import { createUiMiddleware } from './ui';
import type { IncomingMessage, ServerResponse } from 'node:http';

/** API stack shared by the Vite dev server and the production process. Auth runs first. */
export function createApiMiddleware(): Middleware[] {
  return [
    createAuthMiddleware(),
    createUiMiddleware(),
    createLlmLogMiddleware(),
    createBedrockMiddleware(),
    createAnthropicMiddleware(),
    createOllamaMiddleware(),
  ];
}

/** Production handler: APIs, then the built UI in `dist/`. */
export function createProductionHandler(distDir = path.resolve('dist')): (
  req: IncomingMessage,
  res: ServerResponse
) => void {
  const stack = [...createApiMiddleware(), createStaticMiddleware(distDir)];
  return (req, res) => {
    runMiddleware(stack, req, res);
  };
}
