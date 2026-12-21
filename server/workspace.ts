import fs from 'node:fs';
import path from 'node:path';
import { loadUsers } from './auth/store';
import { ADMIN_USERNAME } from './auth/types';
import { getDataDir } from './dataDir';

const SEGMENT = /^[A-Za-z0-9._-]+$/;

/** True when `value` is a single path segment we will open. */
export function isSafeSegment(value: string): boolean {
  return SEGMENT.test(value) && value !== '.' && value !== '..';
}

/** Folder for one signed-in user. */
export function getUserDir(userId: string): string {
  if (!isSafeSegment(userId)) {
    throw new Error('Invalid user id.');
  }
  return path.join(getDataDir(), 'users', userId);
}

/** Saved diagrams for one user. */
export function getUserLibraryDir(userId: string): string {
  return path.join(getUserDir(userId), 'library');
}

/** Company icons for one user. */
export function getUserIconsDir(userId: string): string {
  return path.join(getUserDir(userId), 'icons');
}

/** Drawer state for one user. */
export function getUserUiFile(userId: string): string {
  return path.join(getUserDir(userId), 'ui.json');
}

/** Recent library pointers for one user (see server/recents.ts). */
export function getUserRecentsFile(userId: string): string {
  return path.join(getUserDir(userId), 'recents.json');
}

/** Diagrams copied into the shared library. */
export function getSharedLibraryDir(): string {
  return path.join(getDataDir(), 'shared', 'library');
}

/** Icons copied with shared diagrams. */
export function getSharedIconsDir(): string {
  return path.join(getDataDir(), 'shared', 'icons');
}

function moveFile(from: string, to: string): void {
  if (!fs.existsSync(from) || fs.existsSync(to)) return;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(from, to);
}

function migrationOwnerId(): string | null {
  const users = loadUsers();
  const admin = users.find((user) => user.username === ADMIN_USERNAME);
  if (admin) return admin.id;
  const anyAdmin = users.find((user) => user.role === 'admin');
  if (anyAdmin) return anyAdmin.id;
  return users[0]?.id ?? null;
}

/**
 * Move the old service-wide library and ui.json into per-user folders.
 * Safe to call on every request. Does nothing after the first successful run.
 */
export function migrateLegacyWorkspace(): void {
  const ownerId = migrationOwnerId();
  if (!ownerId) return;

  const dataDir = getDataDir();
  const legacyLibrary = path.join(dataDir, 'library');
  if (fs.existsSync(legacyLibrary) && fs.statSync(legacyLibrary).isDirectory()) {
    const dest = getUserLibraryDir(ownerId);
    fs.mkdirSync(dest, { recursive: true });
    for (const name of fs.readdirSync(legacyLibrary)) {
      moveFile(path.join(legacyLibrary, name), path.join(dest, name));
    }
    if (fs.readdirSync(legacyLibrary).length === 0) {
      fs.rmdirSync(legacyLibrary);
    }
  }

  const legacyUi = path.join(dataDir, 'ui.json');
  if (fs.existsSync(legacyUi) && fs.statSync(legacyUi).isFile()) {
    const text = fs.readFileSync(legacyUi, 'utf8');
    for (const user of loadUsers()) {
      const dest = getUserUiFile(user.id);
      if (!fs.existsSync(dest)) {
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, text, 'utf8');
      }
    }
    fs.renameSync(legacyUi, path.join(dataDir, 'ui.json.legacy'));
  }
}
