import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Middleware } from '../http';
import { bootstrapAdminFromEnv } from './bootstrap';
import { hashPassword, verifyPassword } from './password';
import { setRequestUser } from './request';
import {
  countAdmins,
  createSession,
  deleteSession,
  deleteSessionsForUser,
  findSession,
  findUserById,
  findUserByUsername,
  loadUsers,
  newId,
  recordLogin,
  saveUsers,
} from './store';
import {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  toPublicUser,
  type AuthUser,
  type Role,
  type StoredUser,
} from './types';

type Req = IncomingMessage;
type Res = ServerResponse;

function sendJson(res: Res, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

function setSessionCookie(res: Res, sessionId: string): void {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(sessionId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`
  );
}

function clearSessionCookie(res: Res): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}

function readBody(req: Req, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk: Buffer | string) => {
      body += String(chunk);
      if (body.length > limit) {
        req.destroy();
        reject(new Error('Body too large'));
      }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function normalizeUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const username = raw.trim().toLowerCase();
  if (!/^[a-z0-9._-]{2,32}$/.test(username)) return null;
  return username;
}

function parseRole(raw: unknown): Role | null {
  if (raw === 'admin' || raw === 'user') return raw;
  return null;
}

function resolveAuth(req: Req): AuthUser | null {
  const cookies = parseCookies(req.headers.cookie);
  const sessionId = cookies[SESSION_COOKIE];
  if (!sessionId) return null;
  const session = findSession(sessionId);
  if (!session) return null;
  const user = findUserById(loadUsers(), session.userId);
  if (!user) return null;
  return { id: user.id, username: user.username, role: user.role };
}

async function handleLogin(req: Req, res: Res): Promise<void> {
  let body: unknown;
  try {
    body = JSON.parse(await readBody(req, 4096));
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON body.' });
    return;
  }
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const username = normalizeUsername(record.username);
  const password = typeof record.password === 'string' ? record.password : '';
  if (!username || !password) {
    sendJson(res, 400, { error: 'Username and password are required.' });
    return;
  }

  const user = findUserByUsername(loadUsers(), username);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    sendJson(res, 401, { error: 'Invalid username or password.' });
    return;
  }

  recordLogin(user.id);
  const session = createSession(user.id);
  setSessionCookie(res, session.id);
  const updated = findUserById(loadUsers(), user.id) ?? user;
  sendJson(res, 200, { user: toPublicUser(updated) });
}

function handleLogout(req: Req, res: Res): void {
  const cookies = parseCookies(req.headers.cookie);
  const sessionId = cookies[SESSION_COOKIE];
  if (sessionId) deleteSession(sessionId);
  clearSessionCookie(res);
  sendJson(res, 200, { ok: true });
}

function handleMe(auth: AuthUser | null, res: Res): void {
  if (!auth) {
    sendJson(res, 401, { error: 'Not authenticated.' });
    return;
  }
  sendJson(res, 200, { user: auth });
}

function listUsers(res: Res): void {
  const users = loadUsers().map(toPublicUser);
  sendJson(res, 200, { users });
}

async function createUser(req: Req, res: Res): Promise<void> {
  let body: unknown;
  try {
    body = JSON.parse(await readBody(req, 4096));
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON body.' });
    return;
  }
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const username = normalizeUsername(record.username);
  const password = typeof record.password === 'string' ? record.password : '';
  const role = parseRole(record.role) ?? 'user';
  if (!username || password.length < 8) {
    sendJson(res, 400, {
      error: 'Username (2–32 chars) and password (8+ chars) are required.',
    });
    return;
  }

  const users = loadUsers();
  if (findUserByUsername(users, username)) {
    sendJson(res, 409, { error: 'Username already exists.' });
    return;
  }

  const now = new Date().toISOString();
  const user: StoredUser = {
    id: newId('user'),
    username,
    role,
    passwordHash: hashPassword(password),
    createdAt: now,
    updatedAt: now,
    loginCount: 0,
  };
  users.push(user);
  saveUsers(users);
  sendJson(res, 201, { user: toPublicUser(user) });
}

async function patchUser(req: Req, res: Res, userId: string): Promise<void> {
  let body: unknown;
  try {
    body = JSON.parse(await readBody(req, 4096));
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON body.' });
    return;
  }
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const users = loadUsers();
  const user = findUserById(users, userId);
  if (!user) {
    sendJson(res, 404, { error: 'User not found.' });
    return;
  }

  if (record.role !== undefined) {
    const role = parseRole(record.role);
    if (!role) {
      sendJson(res, 400, { error: 'Role must be admin or user.' });
      return;
    }
    if (user.role === 'admin' && role !== 'admin' && countAdmins(users) <= 1) {
      sendJson(res, 400, { error: 'Cannot demote the last admin.' });
      return;
    }
    user.role = role;
  }

  if (record.password !== undefined) {
    if (typeof record.password !== 'string' || record.password.length < 8) {
      sendJson(res, 400, { error: 'Password must be at least 8 characters.' });
      return;
    }
    user.passwordHash = hashPassword(record.password);
    deleteSessionsForUser(user.id);
  }

  user.updatedAt = new Date().toISOString();
  saveUsers(users);
  sendJson(res, 200, { user: toPublicUser(user) });
}

function deleteUser(res: Res, userId: string): void {
  const users = loadUsers();
  const index = users.findIndex((u) => u.id === userId);
  if (index < 0) {
    sendJson(res, 404, { error: 'User not found.' });
    return;
  }
  const user = users[index];
  if (user.role === 'admin' && countAdmins(users) <= 1) {
    sendJson(res, 400, { error: 'Cannot delete the last admin.' });
    return;
  }

  users.splice(index, 1);
  saveUsers(users);
  deleteSessionsForUser(userId);
  sendJson(res, 200, { ok: true });
}

function matchAdminUserId(url: string): string | null {
  const match = /^\/api\/admin\/users\/([^/]+)$/.exec(url);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/**
 * Auth + admin user routes, and a session gate for other `/api/*` paths.
 * Call `bootstrapAdminFromEnv()` once when the plugin loads.
 */
export function createAuthMiddleware(): Middleware {
  bootstrapAdminFromEnv();

  return (req, res, next) => {
    const url = req.url?.split('?')[0] ?? '';
    if (!url.startsWith('/api/')) {
      next();
      return;
    }

    const method = req.method ?? 'GET';

    if (url === '/api/health' && method === 'GET') {
      sendJson(res, 200, { ok: true });
      return;
    }

    if (url === '/api/auth/login' && method === 'POST') {
      void handleLogin(req, res).catch(() => {
        sendJson(res, 500, { error: 'Login failed.' });
      });
      return;
    }

    const auth = resolveAuth(req);
    if (auth) setRequestUser(req, auth);

    if (url === '/api/auth/me' && method === 'GET') {
      handleMe(auth, res);
      return;
    }

    if (url === '/api/auth/logout' && method === 'POST') {
      handleLogout(req, res);
      return;
    }

    if (!auth) {
      sendJson(res, 401, { error: 'Not authenticated.' });
      return;
    }

    if (url === '/api/admin/users' && method === 'GET') {
      if (auth.role !== 'admin') {
        sendJson(res, 403, { error: 'Admin required.' });
        return;
      }
      listUsers(res);
      return;
    }

    if (url === '/api/admin/users' && method === 'POST') {
      if (auth.role !== 'admin') {
        sendJson(res, 403, { error: 'Admin required.' });
        return;
      }
      void createUser(req, res).catch(() => {
        sendJson(res, 500, { error: 'Could not create user.' });
      });
      return;
    }

    const adminUserId = matchAdminUserId(url);
    if (adminUserId && method === 'PATCH') {
      if (auth.role !== 'admin') {
        sendJson(res, 403, { error: 'Admin required.' });
        return;
      }
      void patchUser(req, res, adminUserId).catch(() => {
        sendJson(res, 500, { error: 'Could not update user.' });
      });
      return;
    }

    if (adminUserId && method === 'DELETE') {
      if (auth.role !== 'admin') {
        sendJson(res, 403, { error: 'Admin required.' });
        return;
      }
      deleteUser(res, adminUserId);
      return;
    }

    next();
  };
}
