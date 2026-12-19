import fs from 'node:fs';
import path from 'node:path';
import { parseUiState, serializeUiState } from '../src/ui/panels';
import { getDataDir } from './dataDir';
import type { Middleware } from './http';

/** Read and write ui.json under BENTO_DATA_DIR. */
export function createUiMiddleware(): Middleware {
  const send = (res: Parameters<Middleware>[1], body: string): void => {
    res.setHeader('Content-Type', 'application/json');
    res.end(body);
  };

  return (req, res, next) => {
    const url = req.url?.split('?')[0];
    if (url !== '/api/ui') {
      next();
      return;
    }
    const file = path.join(getDataDir(), 'ui.json');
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
}
