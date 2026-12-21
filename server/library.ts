import fs from 'node:fs';
import path from 'node:path';
import { requestUser } from './auth/request';
import { readBody, sendJson, type Middleware } from './http';
import {
  getSharedIconsDir,
  getSharedLibraryDir,
  getUserIconsDir,
  getUserLibraryDir,
  isSafeSegment,
  migrateLegacyWorkspace,
} from './workspace';

export type LibraryScope = 'mine' | 'shared';

export interface LibrarySummary {
  id: string;
  fileName: string;
  eyebrow: string;
  title: string;
  lede: string;
  logoFile?: string;
  accountTeam: { ae: string; se: string; csm: string };
  stageCount: number;
  updatedAt: string;
}

interface StoredDiagram {
  id?: string;
  eyebrow?: string;
  title?: string;
  lede?: string;
  logoFile?: string;
  accountTeam?: { ae?: string; se?: string; csm?: string };
  stages?: unknown[];
}

/** True when `id` is a single path segment we are willing to open. */
export function isLibraryId(id: string): boolean {
  return isSafeSegment(id);
}

function libraryDir(scope: LibraryScope, userId: string): string {
  return scope === 'shared' ? getSharedLibraryDir() : getUserLibraryDir(userId);
}

function iconsDir(scope: LibraryScope, userId: string): string {
  return scope === 'shared' ? getSharedIconsDir() : getUserIconsDir(userId);
}

function libraryFile(scope: LibraryScope, userId: string, id: string): string {
  return path.join(libraryDir(scope, userId), `${id}.bento.json`);
}

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function summarize(id: string, diagram: StoredDiagram, updatedAt: string): LibrarySummary {
  const team = diagram.accountTeam ?? {};
  const logoFile =
    typeof diagram.logoFile === 'string' && diagram.logoFile.trim()
      ? diagram.logoFile.trim()
      : undefined;
  return {
    id,
    fileName: `${id}.bento.json`,
    eyebrow: text(diagram.eyebrow, 'LaunchDarkly'),
    title: text(diagram.title, 'Untitled Pipeline'),
    lede: typeof diagram.lede === 'string' ? diagram.lede.trim() : '',
    logoFile,
    accountTeam: {
      ae: typeof team.ae === 'string' ? team.ae.trim() : '',
      se: typeof team.se === 'string' ? team.se.trim() : '',
      csm: typeof team.csm === 'string' ? team.csm.trim() : '',
    },
    stageCount: Array.isArray(diagram.stages) ? diagram.stages.length : 0,
    updatedAt,
  };
}

function readDiagram(
  scope: LibraryScope,
  userId: string,
  id: string
): { diagram: StoredDiagram; updatedAt: string } | null {
  const file = libraryFile(scope, userId, id);
  try {
    const diagram = JSON.parse(fs.readFileSync(file, 'utf8')) as StoredDiagram;
    if (!diagram || !Array.isArray(diagram.stages)) return null;
    return { diagram, updatedAt: fs.statSync(file).mtime.toISOString() };
  } catch {
    return null;
  }
}

/** Summaries for every readable diagram in one library, newest first. */
export function listLibrary(scope: LibraryScope, userId: string): LibrarySummary[] {
  migrateLegacyWorkspace();
  const dir = libraryDir(scope, userId);
  if (!fs.existsSync(dir)) return [];
  const rows: LibrarySummary[] = [];
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.bento.json')) continue;
    const id = name.slice(0, -'.bento.json'.length);
    if (!isLibraryId(id)) continue;
    const loaded = readDiagram(scope, userId, id);
    if (!loaded) continue;
    rows.push(summarize(id, loaded.diagram, loaded.updatedAt));
  }
  rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return rows;
}

function newLibraryId(diagram: StoredDiagram): string {
  const base =
    text(diagram.title, 'diagram')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'diagram';
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${base}-${suffix}`;
}

function copyIcon(fromDir: string, toDir: string, logoFile: string | undefined): void {
  if (!logoFile || !isSafeSegment(logoFile)) return;
  const from = path.join(fromDir, logoFile);
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(toDir, { recursive: true });
  fs.copyFileSync(from, path.join(toDir, logoFile));
}

/** Copy one of the user's diagrams, and its icon, into the shared library. */
export function shareLibraryDiagram(userId: string, id: string): LibrarySummary | null {
  migrateLegacyWorkspace();
  const loaded = readDiagram('mine', userId, id);
  if (!loaded) return null;
  fs.mkdirSync(getSharedLibraryDir(), { recursive: true });
  const dest = libraryFile('shared', userId, id);
  fs.writeFileSync(dest, `${JSON.stringify(loaded.diagram, null, 2)}\n`, 'utf8');
  copyIcon(getUserIconsDir(userId), getSharedIconsDir(), loaded.diagram.logoFile);
  return summarize(id, loaded.diagram, fs.statSync(dest).mtime.toISOString());
}

/** Copy a shared diagram, and its icon, into the user's library. */
export function adoptSharedDiagram(userId: string, id: string): LibrarySummary | null {
  migrateLegacyWorkspace();
  const loaded = readDiagram('shared', userId, id);
  if (!loaded) return null;
  fs.mkdirSync(getUserLibraryDir(userId), { recursive: true });
  const dest = libraryFile('mine', userId, id);
  fs.writeFileSync(dest, `${JSON.stringify(loaded.diagram, null, 2)}\n`, 'utf8');
  copyIcon(getSharedIconsDir(), getUserIconsDir(userId), loaded.diagram.logoFile);
  return summarize(id, loaded.diagram, fs.statSync(dest).mtime.toISOString());
}

function parseScopePath(url: string): { scope: LibraryScope; rest: string } | null {
  if (url === '/api/library' || url.startsWith('/api/library/')) {
    return { scope: 'mine', rest: url.slice('/api/library'.length) };
  }
  if (url === '/api/shared/library' || url.startsWith('/api/shared/library/')) {
    return { scope: 'shared', rest: url.slice('/api/shared/library'.length) };
  }
  return null;
}

/** List, read, save, and share diagrams in the user and shared libraries. */
export function createLibraryMiddleware(): Middleware {
  return (req, res, next) => {
    const url = req.url?.split('?')[0] ?? '';
    const parsed = parseScopePath(url);
    if (!parsed) {
      next();
      return;
    }

    const user = requestUser(req);
    if (!user) {
      sendJson(res, 401, { error: 'Not authenticated.' });
      return;
    }

    migrateLegacyWorkspace();
    const { scope, rest } = parsed;

    if ((rest === '' || rest === '/') && req.method === 'GET') {
      sendJson(res, 200, { items: listLibrary(scope, user.id) });
      return;
    }

    const shareMatch = /^\/([^/]+)\/share$/.exec(rest);
    if (shareMatch && req.method === 'POST') {
      if (scope !== 'mine') {
        sendJson(res, 405, { error: 'Share from your own library.' });
        return;
      }
      const id = decodeURIComponent(shareMatch[1]);
      if (!isLibraryId(id)) {
        sendJson(res, 400, { error: 'Invalid library id.' });
        return;
      }
      const item = shareLibraryDiagram(user.id, id);
      if (!item) {
        sendJson(res, 404, { error: 'That diagram is not in the library.' });
        return;
      }
      sendJson(res, 200, { item });
      return;
    }

    const adoptMatch = /^\/([^/]+)\/adopt$/.exec(rest);
    if (adoptMatch && req.method === 'POST') {
      if (scope !== 'shared') {
        sendJson(res, 405, { error: 'Adopt from the shared library.' });
        return;
      }
      const id = decodeURIComponent(adoptMatch[1]);
      if (!isLibraryId(id)) {
        sendJson(res, 400, { error: 'Invalid library id.' });
        return;
      }
      const item = adoptSharedDiagram(user.id, id);
      if (!item) {
        sendJson(res, 404, { error: 'That diagram is not in the shared library.' });
        return;
      }
      sendJson(res, 200, { item });
      return;
    }

    const match = /^\/([^/]+)$/.exec(rest);
    if (!match) {
      sendJson(res, 404, { error: 'Unknown library path.' });
      return;
    }
    const id = decodeURIComponent(match[1]);

    if (req.method === 'GET') {
      if (!isLibraryId(id)) {
        sendJson(res, 400, { error: 'Invalid library id.' });
        return;
      }
      const loaded = readDiagram(scope, user.id, id);
      if (!loaded) {
        sendJson(res, 404, { error: 'That diagram is not in the library.' });
        return;
      }
      sendJson(res, 200, { id, diagram: loaded.diagram });
      return;
    }

    if (req.method === 'PUT') {
      if (scope !== 'mine') {
        sendJson(res, 405, { error: 'Save into your own library.' });
        return;
      }
      void (async () => {
        try {
          const diagram = JSON.parse(await readBody(req, 2_000_000)) as StoredDiagram;
          if (!diagram || !Array.isArray(diagram.stages)) {
            sendJson(res, 400, { error: 'A diagram needs a stages array.' });
            return;
          }
          const saveId = id === 'new' ? newLibraryId(diagram) : id;
          if (!isLibraryId(saveId)) {
            sendJson(res, 400, { error: 'Invalid library id.' });
            return;
          }
          fs.mkdirSync(getUserLibraryDir(user.id), { recursive: true });
          const file = libraryFile('mine', user.id, saveId);
          fs.writeFileSync(file, `${JSON.stringify(diagram, null, 2)}\n`, 'utf8');
          sendJson(res, 200, {
            item: summarize(saveId, diagram, fs.statSync(file).mtime.toISOString()),
          });
        } catch {
          sendJson(res, 400, { error: 'Could not save that diagram.' });
        }
      })();
      return;
    }

    sendJson(res, 405, { error: 'Method not allowed.' });
  };
}
