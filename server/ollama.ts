import http from 'node:http';
import type { Middleware } from './http';

const OLLAMA_PREFIX = '/api/ollama';

/** Proxy /api/ollama to the local Ollama server. The browser never talks to port 11434. */
export function createOllamaMiddleware(): Middleware {
  const target = (process.env.BENTO_OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');

  return (req, res, next) => {
    const raw = req.url ?? '';
    if (!raw.startsWith(OLLAMA_PREFIX)) {
      next();
      return;
    }
    const upstreamPath = raw.slice(OLLAMA_PREFIX.length) || '/';
    const upstream = new URL(upstreamPath, `${target}/`);
    const proxy = http.request(
      upstream,
      {
        method: req.method,
        headers: { ...req.headers, host: upstream.host },
      },
      (incoming) => {
        res.writeHead(incoming.statusCode ?? 502, incoming.headers);
        incoming.pipe(res);
      }
    );
    proxy.on('error', () => {
      if (!res.headersSent) {
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Cannot reach Ollama.' }));
      }
    });
    req.pipe(proxy);
  };
}
