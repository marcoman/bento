import type { IncomingMessage, ServerResponse } from 'node:http';

/** Continues a middleware chain. An error ends the request. */
export type NextFunction = (err?: unknown) => void;

/** One request handler. Same shape Vite uses, without importing Vite. */
export type Middleware = (
  req: IncomingMessage,
  res: ServerResponse,
  next: NextFunction
) => void;

/** Send a JSON response. */
export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

/** Read a request body, rejecting anything over `limit` bytes. */
export function readBody(req: IncomingMessage, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk: Buffer | string) => {
      body += String(chunk);
      if (body.length > limit) {
        req.destroy();
        reject(new Error('Body too large'));
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

/**
 * Run middleware in order.
 * A handler that calls `next` passes the request on. The last miss is a 404.
 */
export function runMiddleware(
  stack: readonly Middleware[],
  req: IncomingMessage,
  res: ServerResponse
): void {
  let index = 0;
  const next: NextFunction = (err) => {
    if (err) {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end('Internal error');
      }
      return;
    }
    const handler = stack[index];
    index += 1;
    if (!handler) {
      if (!res.headersSent) {
        res.statusCode = 404;
        res.end('Not found');
      }
      return;
    }
    handler(req, res, next);
  };
  next();
}
