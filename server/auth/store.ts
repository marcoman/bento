import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { getDataDir } from '../dataDir';
import type { StoredSession, StoredUser } from './types';
import { SESSION_TTL_MS } from './types';

function usersPath(): string {
  return path.join(getDataDir(), 'users.json');
}

function sessionsPath(): string {
  return path.join(getDataDir(), 'sessions.json');
}

function ensureDataDir(): void {
  fs.mkdirSync(getDataDir(), { recursive: true });
}

function readJsonFile<T>(file: string, fallback: T): T {
  try {
    const text = fs.readFileSync(file, 'utf8');
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(file: string, value: unknown): void {
  ensureDataDir();
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, file);
}

export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(9).toString('hex')}`;
}

export function loadUsers(): StoredUser[] {
  const raw = readJsonFile<unknown>(usersPath(), []);
  if (!Array.isArray(raw)) return [];
  return (raw as StoredUser[]).map((user) => ({
    ...user,
    loginCount: typeof user.loginCount === 'number' ? user.loginCount : 0,
  }));
}

/** Count one successful username/password login. */
export function recordLogin(userId: string): void {
  const users = loadUsers();
  const user = findUserById(users, userId);
  if (!user) return;
  user.loginCount = (user.loginCount ?? 0) + 1;
  user.updatedAt = new Date().toISOString();
  saveUsers(users);
}

export function saveUsers(users: StoredUser[]): void {
  writeJsonFile(usersPath(), users);
}

export function findUserByUsername(
  users: StoredUser[],
  username: string
): StoredUser | undefined {
  const key = username.trim().toLowerCase();
  return users.find((u) => u.username.toLowerCase() === key);
}

export function findUserById(
  users: StoredUser[],
  id: string
): StoredUser | undefined {
  return users.find((u) => u.id === id);
}

function loadSessionsRaw(): StoredSession[] {
  const raw = readJsonFile<unknown>(sessionsPath(), []);
  return Array.isArray(raw) ? (raw as StoredSession[]) : [];
}

export function loadSessions(): StoredSession[] {
  const now = Date.now();
  const raw = loadSessionsRaw();
  const sessions = raw.filter((s) => Date.parse(s.expiresAt) > now);
  if (sessions.length !== raw.length) {
    saveSessions(sessions);
  }
  return sessions;
}

export function saveSessions(sessions: StoredSession[]): void {
  writeJsonFile(sessionsPath(), sessions);
}

export function createSession(userId: string): StoredSession {
  const now = Date.now();
  const session: StoredSession = {
    id: newId('sess'),
    userId,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
  };
  const sessions = loadSessions();
  sessions.push(session);
  saveSessions(sessions);
  return session;
}

export function deleteSession(sessionId: string): void {
  const sessions = loadSessions().filter((s) => s.id !== sessionId);
  saveSessions(sessions);
}

export function deleteSessionsForUser(userId: string): void {
  const sessions = loadSessions().filter((s) => s.userId !== userId);
  saveSessions(sessions);
}

export function findSession(sessionId: string): StoredSession | undefined {
  return loadSessions().find((s) => s.id === sessionId);
}

export function countAdmins(users: StoredUser[]): number {
  return users.filter((u) => u.role === 'admin').length;
}
