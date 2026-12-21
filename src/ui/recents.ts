import type { LibraryScope } from './library';

const LEGACY_STORAGE_KEY = 'bento.recents';
export const MAX_RECENTS = 8;

export interface RecentEntry {
  id: string;
  libraryId: string;
  scope: LibraryScope;
  title: string;
  fileName: string;
  savedAt: string;
}

/** Display label in the Recents menu. */
export function recentMenuLabel(entry: RecentEntry): string {
  return entry.title.trim() || entry.fileName;
}

/** Pure: newest first, dedupe by scope + libraryId, capped. */
export function mergeRecent(
  existing: readonly RecentEntry[],
  entry: Omit<RecentEntry, 'id' | 'savedAt'> & { id?: string; savedAt?: string }
): RecentEntry[] {
  const libraryId = entry.libraryId.trim();
  const next: RecentEntry = {
    id: entry.id ?? `recent-${Date.now()}`,
    libraryId,
    scope: entry.scope,
    title: entry.title.trim() || 'Untitled Pipeline',
    fileName: entry.fileName.trim() || `${libraryId}.bento.json`,
    savedAt: entry.savedAt ?? new Date().toISOString(),
  };
  const rest = existing.filter(
    (item) => !(item.scope === next.scope && item.libraryId === next.libraryId)
  );
  return [next, ...rest].slice(0, MAX_RECENTS);
}

function isScope(value: unknown): value is LibraryScope {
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

/** Drop the old browser-local recents blob (full diagrams). Safe to call often. */
export function clearLegacyRecents(): void {
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Private mode — ignore.
  }
}

async function readError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error || `Recents request failed (${res.status}).`;
  } catch {
    return `Recents request failed (${res.status}).`;
  }
}

/** Load the signed-in user's recent pointers. */
export async function fetchRecents(): Promise<RecentEntry[]> {
  const res = await fetch('/api/recents', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(await readError(res));
  const body = (await res.json()) as { items?: unknown };
  return Array.isArray(body.items) ? body.items.filter(isRecentEntry) : [];
}

/** Replace the signed-in user's recent pointers. */
export async function saveRecents(
  entries: readonly RecentEntry[]
): Promise<RecentEntry[]> {
  const res = await fetch('/api/recents', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: entries.slice(0, MAX_RECENTS) }),
  });
  if (!res.ok) throw new Error(await readError(res));
  const body = (await res.json()) as { items?: unknown };
  return Array.isArray(body.items) ? body.items.filter(isRecentEntry) : [];
}

/** Merge one pointer and persist. */
export async function rememberRecent(
  existing: readonly RecentEntry[],
  entry: Omit<RecentEntry, 'id' | 'savedAt'> & { id?: string; savedAt?: string }
): Promise<RecentEntry[]> {
  return saveRecents(mergeRecent(existing, entry));
}

export function findRecent(
  entries: readonly RecentEntry[],
  id: string
): RecentEntry | null {
  return entries.find((entry) => entry.id === id) ?? null;
}
