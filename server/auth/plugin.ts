import type { Plugin } from 'vite';
import { createAuthMiddleware } from './middleware';

/** Local username/password auth + admin user CRUD. */
export function localAuth(): Plugin {
  const middleware = createAuthMiddleware();
  return {
    name: 'bento-local-auth',
    configureServer(server) {
      // Run before other /api handlers so the session gate applies.
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
