import type { AuthUser, PublicUser, Role } from './types';

async function readJson<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

export async function fetchMe(): Promise<AuthUser | null> {
  const res = await fetch('/api/auth/me', { credentials: 'same-origin' });
  if (res.status === 401) return null;
  if (!res.ok) {
    const body = await readJson<{ error?: string }>(res).catch(
      () => ({}) as { error?: string }
    );
    throw new Error(body.error || 'Could not load session.');
  }
  const body = await readJson<{ user: AuthUser }>(res);
  return body.user;
}

export async function login(
  username: string,
  password: string
): Promise<AuthUser> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const body = await readJson<{ user?: AuthUser; error?: string }>(res);
  if (!res.ok || !body.user) {
    throw new Error(body.error || 'Login failed.');
  }
  return body.user;
}

export async function logout(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
  });
}

export async function listUsers(): Promise<PublicUser[]> {
  const res = await fetch('/api/admin/users', { credentials: 'same-origin' });
  const body = await readJson<{ users?: PublicUser[]; error?: string }>(res);
  if (!res.ok || !body.users) {
    throw new Error(body.error || 'Could not list users.');
  }
  return body.users;
}

export async function createUser(input: {
  username: string;
  password: string;
  role: Role;
}): Promise<PublicUser> {
  const res = await fetch('/api/admin/users', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = await readJson<{ user?: PublicUser; error?: string }>(res);
  if (!res.ok || !body.user) {
    throw new Error(body.error || 'Could not create user.');
  }
  return body.user;
}

export async function updateUser(
  id: string,
  patch: { role?: Role; password?: string }
): Promise<PublicUser> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const body = await readJson<{ user?: PublicUser; error?: string }>(res);
  if (!res.ok || !body.user) {
    throw new Error(body.error || 'Could not update user.');
  }
  return body.user;
}

export async function deleteUser(id: string): Promise<void> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  if (!res.ok) {
    const body = await readJson<{ error?: string }>(res).catch(
      () => ({}) as { error?: string }
    );
    throw new Error(body.error || 'Could not delete user.');
  }
}
