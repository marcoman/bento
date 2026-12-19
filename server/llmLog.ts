import fs from 'node:fs';
import path from 'node:path';
import { getLogDir } from './logDir';
import type { Middleware } from './http';

/** Append LLM performance metrics and transcripts under BENTO_LOG_DIR. */
export function createLlmLogMiddleware(): Middleware {
  return (req, res, next) => {
    const url = req.url?.split('?')[0];
    const logDir = getLogDir();
    const routes: Record<string, string> = {
      '/api/llm-log': path.join(logDir, 'llm-perf.jsonl'),
      '/api/llm-transcript': path.join(logDir, 'llm-transcripts.jsonl'),
    };
    const target = url ? routes[url] : undefined;
    if (!target || req.method !== 'POST') {
      next();
      return;
    }
    let body = '';
    req.on('data', (chunk: Buffer | string) => {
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
}
