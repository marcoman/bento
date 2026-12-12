import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { parseUiState, serializeUiState } from './src/ui/panels';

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

/** Read and write .bento/ui.json. The browser cannot touch the repo itself. */
function uiStateFile(): Plugin {
  const file = path.resolve('.bento/ui.json');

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

export default defineConfig({
  plugins: [react(), referenceIcons(), uiStateFile(), llmPerfLogger()],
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
