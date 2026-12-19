import fs from 'node:fs';
import path from 'node:path';
import type { Middleware } from './http';

const MIME: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

/** Serve the built UI from `distDir`. Unknown paths fall back to index.html. */
export function createStaticMiddleware(distDir: string): Middleware {
  const root = path.resolve(distDir);

  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const url = req.url?.split('?')[0] ?? '/';
    if (url.startsWith('/api/')) {
      next();
      return;
    }

    const relative = decodeURIComponent(url).replace(/^\/+/, '');
    const candidate = path.resolve(root, relative || 'index.html');
    const safe = candidate === root || candidate.startsWith(`${root}${path.sep}`);
    const file = safe && fs.existsSync(candidate) && fs.statSync(candidate).isFile()
      ? candidate
      : path.join(root, 'index.html');

    if (!fs.existsSync(file)) {
      next();
      return;
    }
    const type = MIME[path.extname(file)] ?? 'application/octet-stream';
    res.statusCode = 200;
    res.setHeader('Content-Type', type);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(file).pipe(res);
  };
}
