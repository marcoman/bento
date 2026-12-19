import type { Plugin } from 'vite';
import { createApiMiddleware } from '../app';

/** Session gate, UI state, chat, and LLM logs. Same stack as the production server. */
export function localAuth(): Plugin {
  const stack = createApiMiddleware();
  return {
    name: 'bento-api',
    configureServer(server) {
      // Run before Vite's own handlers so /api stays on this stack.
      for (const middleware of stack) server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      for (const middleware of stack) server.middlewares.use(middleware);
    },
  };
}
