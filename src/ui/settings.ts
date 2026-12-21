export type ThemePref = 'light' | 'dark';

export interface UserSettings {
  theme: ThemePref;
  chatModel: string;
  saveTranscripts: boolean;
}

async function readError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error || `Settings request failed (${res.status}).`;
  } catch {
    return `Settings request failed (${res.status}).`;
  }
}

/** Load the signed-in user's settings. */
export async function fetchSettings(): Promise<UserSettings> {
  const res = await fetch('/api/settings', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(await readError(res));
  return (await res.json()) as UserSettings;
}

/** Save the signed-in user's settings. */
export async function saveSettings(settings: UserSettings): Promise<UserSettings> {
  const res = await fetch('/api/settings', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
  if (!res.ok) throw new Error(await readError(res));
  return (await res.json()) as UserSettings;
}
