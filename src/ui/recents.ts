import type { Diagram } from '../types';

const STORAGE_KEY = 'bento.recents';
const MAX_RECENTS = 8;

export interface RecentEntry {
  id: string;
  name: string;
  savedAt: string;
  diagram: Diagram;
}

/** Pure: newest first, dedupe by name (case-insensitive), capped. */
export function mergeRecent(
  existing: readonly RecentEntry[],
  entry: Omit<RecentEntry, 'id' | 'savedAt'> & { id?: string; savedAt?: string }
): RecentEntry[] {
  const nameKey = entry.name.trim().toLocaleLowerCase();
  const next: RecentEntry = {
    id: entry.id ?? `recent-${Date.now()}`,
    name: entry.name.trim() || 'Untitled.bento.json',
    savedAt: entry.savedAt ?? new Date().toISOString(),
    diagram: entry.diagram,
  };
  const rest = existing.filter((item) => item.name.trim().toLocaleLowerCase() !== nameKey);
  return [next, ...rest].slice(0, MAX_RECENTS);
}

function readStore(): RecentEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isRecentEntry);
  } catch {
    return [];
  }
}

function writeStore(entries: readonly RecentEntry[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function isRecentEntry(value: unknown): value is RecentEntry {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === 'string' &&
    typeof row.name === 'string' &&
    typeof row.savedAt === 'string' &&
    row.diagram !== null &&
    typeof row.diagram === 'object' &&
    Array.isArray((row.diagram as Diagram).stages)
  );
}

export function listRecents(): RecentEntry[] {
  return readStore();
}

export function rememberRecent(name: string, diagram: Diagram): RecentEntry[] {
  const next = mergeRecent(readStore(), { name, diagram });
  writeStore(next);
  return next;
}

export function findRecent(id: string): RecentEntry | null {
  return readStore().find((entry) => entry.id === id) ?? null;
}
