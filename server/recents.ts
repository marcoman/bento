import fs from 'node:fs';
import { requestUser } from './auth/request';
import { readBody, sendJson, type Middleware } from './http';
import { getUserRecentsFile } from './workspace';

export type RecentScope = 'mine' | 'shared';

export interface RecentEntry {
  id: string;
  libraryId: string;
  scope: RecentScope;
  title: string;
  fileName: string;
  savedAt: string;
}

export const MAX_RECENTS = 8;

function isScope(value: unknown): value is RecentScope {
  return value === 'mine' || value === 'shared';
}

function isRecentEntry(value: unknown): value is RecentEntry {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === 'string' &&
    typeof row.libraryId === 'string' &&
    isScope(row.scope) &&
    typeof row.title === 'string' &&
    typeof row.fileName === 'string' &&
    typeof row.savedAt === 'string'
  );
}

/** Normalize a recents payload. Drops invalid rows. */
export function parseRecents(raw: unknown): RecentEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isRecentEntry).slice(0, MAX_RECENTS);
}

/** Read one user's recents, or [] when missing. */
export function readUserRecents(userId: string): RecentEntry[] {
  try {
    return parseRecents(JSON.parse(fs.readFileSync(getUserRecentsFile(userId), 'utf8')));
  } catch {
    return [];
  }
}

/** Replace one user's recents list. */
export function writeUserRecents(
  userId: string,
  entries: readonly RecentEntry[]
): RecentEntry[] {
  const next = parseRecents(entries);
  const file = getUserRecentsFile(userId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  return next;
}

/** Read and write recents.json in the signed-in user's folder. */
export function createRecentsMiddleware(): Middleware {
  return (req, res, next) => {
    const url = req.url?.split('?')[0] ?? '';
    if (url !== '/api/recents') {
      next();
      return;
    }
    const user = requestUser(req);
    if (!user) {
      sendJson(res, 401, { error: 'Not authenticated.' });
      return;
    }
    if (req.method === 'GET') {
      sendJson(res, 200, { items: readUserRecents(user.id) });
      return;
    }
    if (req.method === 'PUT') {
      void (async () => {
        try {
          const body = JSON.parse(await readBody(req, 64_000)) as unknown;
          const items =
            body && typeof body === 'object' && Array.isArray((body as { items?: unknown }).items)
              ? (body as { items: unknown }).items
              : body;
          sendJson(res, 200, { items: writeUserRecents(user.id, parseRecents(items)) });
        } catch {
          sendJson(res, 400, { error: 'Could not save recents.' });
        }
      })();
      return;
    }
    sendJson(res, 405, { error: 'Method not allowed.' });
  };
}
