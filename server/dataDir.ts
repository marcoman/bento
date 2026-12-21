import path from 'node:path';

/** Root for server-side state (users, sessions, per-user workspaces, shared). Default: `.bento`. */
export function getDataDir(): string {
  const raw = (process.env.BENTO_DATA_DIR || '').trim();
  return path.resolve(raw || '.bento');
}
