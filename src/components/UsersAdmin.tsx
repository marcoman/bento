import React, { useCallback, useEffect, useState } from 'react';
import {
  createUser,
  deleteUser,
  listUsers,
  updateUser,
} from '../auth/api';
import { useAuth } from '../auth/AuthContext';
import type { PublicUser, Role } from '../auth/types';

export function UsersAdmin() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<Role>('user');

  const [passwordEdits, setPasswordEdits] = useState<Record<string, string>>({});

  const refresh = useCallback(async () => {
    setError(null);
    try {
      setUsers(await listUsers());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load users.');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const adminCount = users.filter((u) => u.role === 'admin').length;

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await createUser({
        username: newUsername,
        password: newPassword,
        role: newRole,
      });
      setNewUsername('');
      setNewPassword('');
      setNewRole('user');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create user.');
    } finally {
      setBusy(false);
    }
  };

  const handleRoleChange = async (user: PublicUser, role: Role) => {
    if (user.role === role) return;
    setBusy(true);
    setError(null);
    try {
      await updateUser(user.id, { role });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change role.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async (user: PublicUser) => {
    const password = passwordEdits[user.id]?.trim() ?? '';
    if (password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateUser(user.id, { password });
      setPasswordEdits((prev) => {
        const next = { ...prev };
        delete next[user.id];
        return next;
      });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (user: PublicUser) => {
    const label =
      user.id === me.id
        ? 'Delete your own account? You will be signed out.'
        : `Delete user “${user.username}”?`;
    if (!window.confirm(label)) return;
    setBusy(true);
    setError(null);
    try {
      await deleteUser(user.id);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete user.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="users-admin">
      <p className="field-hint">
        Local accounts only. Admins can add users, change roles, and reset
        passwords. IdP comes later.
      </p>

      {error && <p className="auth-error">{error}</p>}

      <form className="users-admin-create" onSubmit={handleCreate}>
        <h3 className="users-admin-heading">Add user</h3>
        <div className="users-admin-row">
          <input
            className="auth-input"
            placeholder="username"
            autoComplete="off"
            value={newUsername}
            onChange={(e) => setNewUsername(e.target.value)}
            disabled={busy}
            required
          />
          <input
            className="auth-input"
            type="password"
            placeholder="password (8+)"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            disabled={busy}
            required
            minLength={8}
          />
          <select
            className="auth-input"
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as Role)}
            disabled={busy}
          >
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
          <button className="btn btn-primary" type="submit" disabled={busy}>
            Add
          </button>
        </div>
      </form>

      <ul className="users-admin-list" aria-label="Users">
        {users.map((user) => {
          const isLastAdmin = user.role === 'admin' && adminCount <= 1;
          return (
            <li key={user.id} className="users-admin-item">
              <div className="users-admin-meta">
                <strong>{user.username}</strong>
                {user.id === me.id && (
                  <span className="users-admin-you">you</span>
                )}
                <span className="users-admin-logins">
                  {user.loginCount} {user.loginCount === 1 ? 'login' : 'logins'}
                </span>
              </div>
              <div className="users-admin-row">
                <select
                  className="auth-input"
                  value={user.role}
                  disabled={busy || isLastAdmin}
                  onChange={(e) =>
                    void handleRoleChange(user, e.target.value as Role)
                  }
                  title={
                    isLastAdmin
                      ? 'Cannot demote the last admin'
                      : 'Change role'
                  }
                >
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                </select>
                <input
                  className="auth-input"
                  type="password"
                  placeholder="new password"
                  autoComplete="new-password"
                  value={passwordEdits[user.id] ?? ''}
                  onChange={(e) =>
                    setPasswordEdits((prev) => ({
                      ...prev,
                      [user.id]: e.target.value,
                    }))
                  }
                  disabled={busy}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => void handlePasswordReset(user)}
                >
                  Reset password
                </button>
                <button
                  type="button"
                  className="btn btn-danger-outline"
                  disabled={busy || isLastAdmin}
                  title={
                    isLastAdmin
                      ? 'Cannot delete the last admin'
                      : 'Delete user'
                  }
                  onClick={() => void handleDelete(user)}
                >
                  Delete
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
