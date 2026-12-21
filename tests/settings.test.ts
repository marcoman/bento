import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { recordLogin, loadUsers, saveUsers } from '../server/auth/store';
import { parseUserSettings, readUserSettings, writeUserSettings } from '../server/settings';
import fs from 'node:fs';

const savedDir = process.env.BENTO_DATA_DIR;
let tempDir = '';

afterEach(() => {
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  tempDir = '';
  if (savedDir === undefined) delete process.env.BENTO_DATA_DIR;
  else process.env.BENTO_DATA_DIR = savedDir;
});

describe('user settings and login count', () => {
  it('defaults unknown settings and keeps a dark theme', () => {
    expect(parseUserSettings(null)).toEqual({
      theme: 'light',
      chatModel: '',
      saveTranscripts: false,
    });
    expect(parseUserSettings({ theme: 'dark', chatModel: ' ollama:a ', saveTranscripts: true })).toEqual({
      theme: 'dark',
      chatModel: 'ollama:a',
      saveTranscripts: true,
    });
  });

  it('writes settings into the user folder', () => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'bento-settings-'));
    process.env.BENTO_DATA_DIR = tempDir;
    writeUserSettings('user_aaa', {
      theme: 'dark',
      chatModel: 'bedrock:qwen',
      saveTranscripts: true,
    });
    expect(readUserSettings('user_aaa')).toEqual({
      theme: 'dark',
      chatModel: 'bedrock:qwen',
      saveTranscripts: true,
    });
    expect(fs.existsSync(path.join(tempDir, 'users', 'user_aaa', 'settings.json'))).toBe(true);
  });

  it('counts successful logins and treats a missing count as zero', () => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'bento-settings-'));
    process.env.BENTO_DATA_DIR = tempDir;
    saveUsers([
      {
        id: 'user_aaa',
        username: 'marco',
        role: 'admin',
        passwordHash: 'x',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
    expect(loadUsers()[0]?.loginCount).toBe(0);
    recordLogin('user_aaa');
    recordLogin('user_aaa');
    expect(loadUsers()[0]?.loginCount).toBe(2);
  });
});
