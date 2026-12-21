export type Role = 'admin' | 'user';

export type StoredUser = {
  id: string;
  username: string;
  role: Role;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
  loginCount?: number;
};

export type PublicUser = {
  id: string;
  username: string;
  role: Role;
  createdAt: string;
  updatedAt: string;
  loginCount: number;
};

export type StoredSession = {
  id: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
};

export type AuthUser = {
  id: string;
  username: string;
  role: Role;
};

export const SESSION_COOKIE = 'bento_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const ADMIN_USERNAME = 'marco';

export function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    loginCount: typeof user.loginCount === 'number' ? user.loginCount : 0,
  };
}
