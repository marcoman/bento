import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { writeAboutMeta } from './scripts/aboutMeta.mjs';
import { localAuth } from './server/auth/plugin';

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

export default defineConfig({
  define: {
    __BENTO_ABOUT__: JSON.stringify(aboutMeta),
  },
  plugins: [react(), aboutInfo(), referenceIcons(), localAuth()],
});
