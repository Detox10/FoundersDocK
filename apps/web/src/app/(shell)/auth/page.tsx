'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Avatar, Badge, Button, Card, ProfileHeaderSkeleton, StateNotice } from '@innovanta/ui';
import { apiFetch, formatApiError } from '../../../lib/api';

interface AuthMeResponse {
  user: {
    id: string;
    email: string;
    role: string;
    profile?: {
      displayName: string;
      headline?: string | null;
      visibility: string;
    } | null;
  };
}

interface SessionRecord {
  id: string;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
}

export default function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [user, setUser] = useState<AuthMeResponse['user'] | null>(null);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');

  async function loadSessions() {
    try {
      const res = await apiFetch<SessionRecord[]>('/auth/sessions');
      setSessions(res);
    } catch {
      setSessions([]);
    }
  }

  async function loadSession() {
    setLoading(true);
    try {
      const res = await apiFetch<AuthMeResponse>('/auth/me');
      setUser(res.user);
      setError(null);
      await loadSessions();
    } catch {
      setUser(null);
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSession();
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'register') {
        const res = await apiFetch<AuthMeResponse>('/auth/register', {
          method: 'POST',
          body: JSON.stringify({ email, password, displayName }),
        });
        setUser(res.user);
      } else {
        const res = await apiFetch<AuthMeResponse>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setUser(res.user);
      }
      setPassword('');
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
      setUser(null);
      setSessions([]);
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/auth/sessions/${sessionId}`, { method: 'DELETE' });
      setNotice('Session revoked.');
      await loadSessions();
    } catch (err) {
      setError(formatApiError(err));
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setNotice('Password changed. Other sessions were revoked.');
      await loadSessions();
    } catch (err) {
      setError(formatApiError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetRequest(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/auth/password-reset/request', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail }),
      });
      setNotice('If an account exists for that email, a reset token has been issued.');
    } catch (err) {
      setError(formatApiError(err));
    }
  }

  async function handleResetConfirm(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/auth/password-reset/confirm', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, newPassword: resetNewPassword }),
      });
      setResetToken('');
      setResetNewPassword('');
      setNotice('Password reset complete. You can now sign in with your new password.');
    } catch (err) {
      setError(formatApiError(err));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Account & Session</h1>
          <p className="text-sm text-slate-600">
            Authenticated via server-side HttpOnly session cookies.
          </p>
        </div>
        <Badge tone="blue">Auth / Session</Badge>
      </div>

      {notice && <StateNotice kind="empty" title="Account notice" description={notice} />}

      {loading ? (
        <ProfileHeaderSkeleton />
      ) : user ? (
        <div className="space-y-6">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar name={user.profile?.displayName ?? user.email} size="md" />
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {user.profile?.displayName ?? user.email}
                  </h2>
                  <p className="text-sm text-slate-600">
                    {user.email} · Role: {user.role}
                  </p>
                </div>
              </div>
              <Badge tone="success">Active Session</Badge>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/profile"
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Edit Profile
              </Link>
              <Button variant="secondary" onClick={handleLogout} disabled={submitting}>
                {submitting ? 'Signing out...' : 'Sign out'}
              </Button>
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Active Sessions ({sessions.length})</h2>
            {error && <StateNotice kind="error" title="Session error" description={error} />}
            {sessions.length === 0 ? (
              <p className="text-sm text-slate-500">No active sessions found.</p>
            ) : (
              <div className="space-y-2">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-900">{s.userAgent ?? 'Browser session'}</p>
                      <p className="text-xs text-slate-500">
                        Last seen {new Date(s.lastSeenAt).toLocaleDateString()} · Expires{' '}
                        {new Date(s.expiresAt).toLocaleDateString()}
                      </p>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => void handleRevokeSession(s.id)}>
                      Revoke
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="max-w-lg space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
            <form onSubmit={handleChangePassword} className="space-y-3">
              <input
                type="password"
                required
                placeholder="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="New password (min 8 chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <Button type="submit" size="sm" disabled={submitting}>
                Update password
              </Button>
            </form>
          </Card>
        </div>
      ) : (
        <Card className="max-w-lg space-y-5">
          <div className="flex gap-2 border-b border-slate-200 pb-3">
            <Button
              variant={mode === 'login' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => setMode('login')}
            >
              Sign in
            </Button>
            <Button
              variant={mode === 'register' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => setMode('register')}
            >
              Create account
            </Button>
          </div>

          {error && <StateNotice kind="error" title="Authentication error" description={error} />}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="displayName" className="block text-sm font-medium text-slate-700">
                  Display name
                </label>
                <input
                  id="displayName"
                  type="text"
                  required
                  minLength={2}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <Button type="submit" disabled={submitting}>
              {submitting
                ? 'Submitting...'
                : mode === 'register'
                  ? 'Create account'
                  : 'Sign in'}
            </Button>
          </form>

          <div className="space-y-4 border-t border-slate-200 pt-4">
            <h2 className="text-sm font-semibold text-slate-900">Reset forgotten password</h2>
            <form onSubmit={handleResetRequest} className="flex gap-2">
              <input
                type="email"
                required
                placeholder="Account email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <Button type="submit" size="sm" variant="secondary">
                Request reset
              </Button>
            </form>
            <form onSubmit={handleResetConfirm} className="grid gap-2 sm:grid-cols-3">
              <input
                type="text"
                required
                placeholder="Reset token"
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="New password"
                value={resetNewPassword}
                onChange={(e) => setResetNewPassword(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <Button type="submit" size="sm">
                Confirm reset
              </Button>
            </form>
          </div>
        </Card>
      )}
    </div>
  );
}
