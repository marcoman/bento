import { hashPassword } from './password';
import {
  findUserByUsername,
  loadUsers,
  newId,
  saveUsers,
} from './store';
import { ADMIN_USERNAME, type StoredUser } from './types';

/**
 * If `BENTO_ADMIN_PASSWORD` is set, upsert admin `marco` with that password.
 * Used for first boot and forgotten-password recovery (set env → restart → unset).
 */
export function bootstrapAdminFromEnv(): void {
  const password = (process.env.BENTO_ADMIN_PASSWORD || '').trim();
  if (!password) return;

  const users = loadUsers();
  const now = new Date().toISOString();
  const existing = findUserByUsername(users, ADMIN_USERNAME);

  if (existing) {
    existing.role = 'admin';
    existing.passwordHash = hashPassword(password);
    existing.updatedAt = now;
    saveUsers(users);
    console.info(
      `[bento-auth] Reset password for admin "${ADMIN_USERNAME}" from BENTO_ADMIN_PASSWORD.`
    );
    return;
  }

  const user: StoredUser = {
    id: newId('user'),
    username: ADMIN_USERNAME,
    role: 'admin',
    passwordHash: hashPassword(password),
    createdAt: now,
    updatedAt: now,
    loginCount: 0,
  };
  users.push(user);
  saveUsers(users);
  console.info(
    `[bento-auth] Created admin "${ADMIN_USERNAME}" from BENTO_ADMIN_PASSWORD.`
  );
}
