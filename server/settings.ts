import fs from 'node:fs';
import path from 'node:path';
import { requestUser } from './auth/request';
import { readBody, sendJson, type Middleware } from './http';
import { getUserDir } from './workspace';

export type ThemePref = 'light' | 'dark';

export interface UserSettings {
  theme: ThemePref;
  chatModel: string;
  saveTranscripts: boolean;
}

const DEFAULT_SETTINGS: UserSettings = {
  theme: 'light',
  chatModel: '',
  saveTranscripts: false,
};

/** Settings file for one signed-in user. */
export function getUserSettingsFile(userId: string): string {
  return path.join(getUserDir(userId), 'settings.json');
}

/** Normalize a settings payload. Unknown values fall back to the defaults. */
export function parseUserSettings(raw: unknown): UserSettings {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    theme: record.theme === 'dark' ? 'dark' : 'light',
    chatModel: typeof record.chatModel === 'string' ? record.chatModel.trim() : '',
    saveTranscripts: record.saveTranscripts === true,
  };
}

/** Read one user's settings, or the defaults when the file is missing. */
export function readUserSettings(userId: string): UserSettings {
  try {
    return parseUserSettings(JSON.parse(fs.readFileSync(getUserSettingsFile(userId), 'utf8')));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Write one user's settings. */
export function writeUserSettings(userId: string, settings: UserSettings): UserSettings {
  const file = getUserSettingsFile(userId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(settings, null, 2)}\n`, 'utf8');
  return settings;
}

/** Read and write settings.json in the signed-in user's folder. */
export function createSettingsMiddleware(): Middleware {
  return (req, res, next) => {
    const url = req.url?.split('?')[0] ?? '';
    if (url !== '/api/settings') {
      next();
      return;
    }
    const user = requestUser(req);
    if (!user) {
      sendJson(res, 401, { error: 'Not authenticated.' });
      return;
    }
    if (req.method === 'GET') {
      sendJson(res, 200, readUserSettings(user.id));
      return;
    }
    if (req.method === 'PUT') {
      void (async () => {
        try {
          const settings = parseUserSettings(JSON.parse(await readBody(req, 8000)));
          sendJson(res, 200, writeUserSettings(user.id, settings));
        } catch {
          sendJson(res, 400, { error: 'Could not save settings.' });
        }
      })();
      return;
    }
    sendJson(res, 405, { error: 'Method not allowed.' });
  };
}
