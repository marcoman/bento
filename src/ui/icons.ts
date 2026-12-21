export type IconScope = 'mine' | 'shared';

async function readError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error || `Icon request failed (${res.status}).`;
  } catch {
    return `Icon request failed (${res.status}).`;
  }
}

function iconsPrefix(scope: IconScope): string {
  return scope === 'shared' ? '/api/shared/icons' : '/api/icons';
}

/** Names of icons already stored in this workspace. */
export async function fetchIconNames(scope: IconScope = 'mine'): Promise<string[]> {
  const res = await fetch(iconsPrefix(scope), { credentials: 'same-origin' });
  if (!res.ok) throw new Error(await readError(res));
  const body = (await res.json()) as { items?: string[] };
  return body.items ?? [];
}

/** Load an icon as a data URL so the canvas and HTML export can use it. */
export async function fetchIconDataUrl(
  name: string,
  scope: IconScope = 'mine'
): Promise<string | null> {
  const res = await fetch(`${iconsPrefix(scope)}/${encodeURIComponent(name)}`, {
    credentials: 'same-origin',
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(await readError(res));
  const blob = await res.blob();
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.onerror = () => reject(new Error('Could not read that icon.'));
    reader.readAsDataURL(blob);
  });
}

/** Store an uploaded logo in the signed-in user's icon folder. */
export async function saveIcon(name: string, dataUrl: string): Promise<string> {
  const res = await fetch(`/api/icons/${encodeURIComponent(name)}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataUrl }),
  });
  if (!res.ok) throw new Error(await readError(res));
  const body = (await res.json()) as { name: string };
  return body.name;
}

/** Match the server's stored icon file name. */
export function storedIconName(raw: string): string | null {
  const base = raw.split(/[/\\]/).pop()?.trim() ?? '';
  const extMatch = /\.(png|jpe?g|svg|webp)$/i.exec(base);
  if (!extMatch) return null;
  const ext = extMatch[1].toLowerCase() === 'jpeg' ? 'jpg' : extMatch[1].toLowerCase();
  const stem = base
    .slice(0, -extMatch[0].length)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${stem || 'icon'}.${ext}`;
}
