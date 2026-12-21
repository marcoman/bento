import type { AccountTeam } from '../types';

export type LibraryScope = 'mine' | 'shared';

export interface LibrarySummary {
  id: string;
  fileName: string;
  eyebrow: string;
  title: string;
  lede: string;
  logoFile?: string;
  accountTeam: AccountTeam;
  stageCount: number;
  updatedAt: string;
}

/** Card title for a pipeline template in the library. */
export function templateLibraryTitle(name: string): string {
  return `Template: ${name}`;
}

/** Two-letter mark for a library card when the company logo is not stored with the diagram. */
export function libraryMonogram(title: string, eyebrow: string): string {
  const source = title.trim() || eyebrow.trim() || 'Bento';
  const words = source.split(/\s+/).filter((word) => /^[A-Za-z0-9]/.test(word));
  if (words.length >= 2) {
    return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

async function readError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error || `Library request failed (${res.status}).`;
  } catch {
    return `Library request failed (${res.status}).`;
  }
}

function libraryPrefix(scope: LibraryScope): string {
  return scope === 'shared' ? '/api/shared/library' : '/api/library';
}

/** List saved diagrams, newest first. */
export async function fetchLibrary(scope: LibraryScope = 'mine'): Promise<LibrarySummary[]> {
  const res = await fetch(libraryPrefix(scope), { credentials: 'same-origin' });
  if (!res.ok) throw new Error(await readError(res));
  const body = (await res.json()) as { items?: LibrarySummary[] };
  return body.items ?? [];
}

/** Load one saved diagram. */
export async function fetchLibraryDiagram(
  id: string,
  scope: LibraryScope = 'mine'
): Promise<unknown> {
  const res = await fetch(`${libraryPrefix(scope)}/${encodeURIComponent(id)}`, {
    credentials: 'same-origin',
  });
  if (!res.ok) throw new Error(await readError(res));
  const body = (await res.json()) as { diagram?: unknown };
  return body.diagram;
}

/** Save a diagram into the signed-in user's library. Pass null to create a new entry. */
export async function saveLibraryDiagram(
  id: string | null,
  diagram: unknown
): Promise<LibrarySummary> {
  const target = id ?? 'new';
  const res = await fetch(`/api/library/${encodeURIComponent(target)}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(diagram),
  });
  if (!res.ok) throw new Error(await readError(res));
  const body = (await res.json()) as { item: LibrarySummary };
  return body.item;
}

/** Copy one of the user's diagrams into the shared library. */
export async function shareLibraryDiagram(id: string): Promise<LibrarySummary> {
  const res = await fetch(`/api/library/${encodeURIComponent(id)}/share`, {
    method: 'POST',
    credentials: 'same-origin',
  });
  if (!res.ok) throw new Error(await readError(res));
  const body = (await res.json()) as { item: LibrarySummary };
  return body.item;
}

/** Copy a shared diagram into the signed-in user's library. */
export async function adoptSharedDiagram(id: string): Promise<LibrarySummary> {
  const res = await fetch(`/api/shared/library/${encodeURIComponent(id)}/adopt`, {
    method: 'POST',
    credentials: 'same-origin',
  });
  if (!res.ok) throw new Error(await readError(res));
  const body = (await res.json()) as { item: LibrarySummary };
  return body.item;
}
