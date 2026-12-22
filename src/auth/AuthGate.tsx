import React, { useCallback, useEffect, useState } from 'react';
import App from '../App';
import { BrandMark } from '../components/BrandMark';
import { fetchMe, login, logout as apiLogout } from './api';
import { AuthProvider } from './AuthContext';
import type { AuthUser } from './types';

type GateState =
  | { status: 'loading' }
  | { status: 'anon' }
  | { status: 'authed'; user: AuthUser };

export function AuthGate() {
  const [state, setState] = useState<GateState>({ status: 'loading' });
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const user = await fetchMe();
        if (cancelled) return;
        setState(user ? { status: 'authed', user } : { status: 'anon' });
      } catch {
        if (cancelled) return;
        setState({ status: 'anon' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = useCallback(async () => {
    await apiLogout();
    setUsername('');
    setPassword('');
    setError(null);
    setState({ status: 'anon' });
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const user = await login(username, password);
      setPassword('');
      setState({ status: 'authed', user });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setBusy(false);
    }
  };

  if (state.status === 'loading') {
    return (
      <div className="auth-gate">
        <p className="auth-muted">Checking session…</p>
      </div>
    );
  }

  if (state.status === 'authed') {
    return (
      <AuthProvider user={state.user} logout={handleLogout}>
        <App />
      </AuthProvider>
    );
  }

  return (
    <div className="auth-gate">
      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="auth-brand-lockup">
          <BrandMark size={40} />
          <h1 className="auth-brand">bento</h1>
        </div>
        <p className="auth-muted">
          Sign in with your local account. Bootstrap admin username is{' '}
          <code>marco</code> (not <code>admin</code>), with the password from{' '}
          <code>BENTO_ADMIN_PASSWORD</code>.
        </p>
        <label className="auth-label">
          Username
          <input
            className="auth-input"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            disabled={busy}
            required
          />
        </label>
        <label className="auth-label">
          Password
          <input
            className="auth-input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={busy}
            required
          />
        </label>
        {error && <p className="auth-error">{error}</p>}
        <button className="btn btn-primary auth-submit" type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
