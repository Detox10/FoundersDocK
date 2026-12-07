'use client';

import { Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  PageHeader,
  ProfileHeaderSkeleton,
  StateNotice,
} from '@innovanta/ui';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { useToast } from '../../../components/ToastProvider';
import { ApiClientError, apiFetch, formatApiError } from '../../../lib/api';

interface AuthMeResponse {
  user: {
    id: string;
    email: string;
    role: string;
    profile?: {
      displayName: string;
      username?: string | null;
      headline?: string | null;
      visibility?: string;
    } | null;
  };
  hasProfile?: boolean;
}

interface SessionRecord {
  id: string;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
}

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

const REFERRAL_STORAGE_KEY = 'foundersdock:ref';

function sanitizeRefHandle(raw: string | null | undefined): string {
  if (!raw) return '';
  const cleaned = raw.replace(/^@/, '').trim();
  return /^[a-z0-9_-]{3,40}$/i.test(cleaned) ? cleaned : '';
}

function AuthResetParamsWatcher({
  onResetToken,
  onRefHandle,
  onRegisterMode,
}: {
  onResetToken: (token: string) => void;
  onRefHandle: (ref: string) => void;
  onRegisterMode: () => void;
}) {
  const searchParams = useSearchParams();
  useEffect(() => {
    const modeParam = searchParams.get('mode');
    const tokenParam = searchParams.get('token')?.trim();
    const refParam = sanitizeRefHandle(searchParams.get('ref'));
    if (refParam) {
      try {
        window.sessionStorage.setItem(REFERRAL_STORAGE_KEY, refParam);
      } catch {
        // Ignore storage errors
      }
      onRefHandle(refParam);
    }
    if (modeParam === 'reset' && tokenParam) {
      onResetToken(tokenParam);
    } else if (modeParam === 'register') {
      onRegisterMode();
    }
  }, [searchParams, onResetToken, onRefHandle, onRegisterMode]);
  return null;
}

export default function AuthPage() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [mode, setMode] = useState<AuthMode>('login');
  const [user, setUser] = useState<AuthMeResponse['user'] | null>(null);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorObj, setErrorObj] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [referrerHandle, setReferrerHandle] = useState('');

  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const handleResetTokenParam = useCallback((token: string) => {
    setResetToken(token);
    setMode('reset');
    setErrorObj(null);
    setNotice(null);
  }, []);

  const handleRefParam = useCallback((ref: string) => {
    setReferrerHandle(ref);
  }, []);

  const handleRegisterModeParam = useCallback(() => {
    setMode('register');
    setErrorObj(null);
    setNotice(null);
  }, []);

  useEffect(() => {
    try {
      const saved = sanitizeRefHandle(window.sessionStorage.getItem(REFERRAL_STORAGE_KEY));
      if (saved) setReferrerHandle(saved);
    } catch {
      // Ignore storage errors
    }
  }, []);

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
      setErrorObj(null);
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

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setErrorObj(null);
    setNotice(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorObj(null);
    setNotice(null);
    try {
      if (mode === 'register') {
        const res = await apiFetch<AuthMeResponse>('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
            displayName,
            ...(referrerHandle ? { ref: referrerHandle } : {}),
          }),
        });
        try {
          window.sessionStorage.removeItem(REFERRAL_STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }
        setUser(res.user);
        setPassword('');
        router.replace('/onboarding');
        return;
      }
      const res = await apiFetch<AuthMeResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      setUser(res.user);
      setPassword('');
      router.replace(res.hasProfile ? '/validate' : '/onboarding');
      return;
    } catch (err) {
      setErrorObj(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorObj(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      });
      setNotice(
        res.message ||
          'If an account exists for that email, a password reset link has been sent.',
      );
      pushToast({
        title: 'Reset request accepted',
        description: 'Check your email inbox (or server console in local dev).',
        tone: 'obsidian',
      });
    } catch (err) {
      setErrorObj(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorObj(null);
    setNotice(null);

    if (resetPassword !== confirmResetPassword) {
      setErrorObj(new Error('Passwords do not match.'));
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, newPassword: resetPassword }),
      });
      setResetPassword('');
      setConfirmResetPassword('');
      setResetToken('');
      setMode('login');
      setNotice(res.message || 'Password updated. Please sign in with your new password.');
      pushToast({
        title: 'Password reset — please sign in',
        description: 'All previous sessions were signed out for your security.',
        tone: 'lime',
      });
    } catch (err) {
      setErrorObj(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    setSubmitting(true);
    setErrorObj(null);
    setNotice(null);
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
      setUser(null);
      setSessions([]);
    } catch (err) {
      setErrorObj(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setErrorObj(null);
    setNotice(null);
    try {
      await apiFetch(`/auth/sessions/${sessionId}`, { method: 'DELETE' });
      setNotice('Session revoked.');
      await loadSessions();
    } catch (err) {
      setErrorObj(err);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setErrorObj(null);
    setNotice(null);
    if (confirmNewPassword && newPassword !== confirmNewPassword) {
      setErrorObj(new Error('New passwords do not match.'));
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setNotice('Password changed. Other sessions were signed out.');
      pushToast({
        title: 'Password updated',
        description: 'Your current session stayed active.',
        tone: 'lime',
      });
      await loadSessions();
    } catch (err) {
      setErrorObj(err);
    } finally {
      setSubmitting(false);
    }
  }

  const formattedError = errorObj ? formatApiError(errorObj) : null;
  const isDuplicateEmailError =
    errorObj instanceof ApiClientError && errorObj.code === 'EMAIL_ALREADY_EXISTS';

  return (
    <div className="space-y-6">
      <Suspense fallback={null}>
        <AuthResetParamsWatcher
          onResetToken={handleResetTokenParam}
          onRefHandle={handleRefParam}
          onRegisterMode={handleRegisterModeParam}
        />
      </Suspense>

      <PageHeader
        title="Account & Session"
        description="Sign in or create your account in seconds to validate products and earn verified proof."
        badge={
          <Badge tone="obsidian" dot>
            Auth / Session
          </Badge>
        }
      />

      {notice ? <StateNotice kind="success" title="Account notice" description={notice} /> : null}

      {loading ? (
        <ProfileHeaderSkeleton />
      ) : user ? (
        <div className="space-y-6">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={user.profile?.displayName ?? user.email} size="md" />
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-semibold text-[#111318]">
                    {user.profile?.displayName ?? user.email}
                  </h2>
                  <p className="truncate text-sm text-[#525866]">
                    {user.email} · Role: {user.role}
                  </p>
                </div>
              </div>
              <Badge tone="lime" dot>
                Active Session
              </Badge>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/validate">
                <Button size="sm" variant="primary">
                  Open Test Lab
                </Button>
              </Link>
              <Link href="/profile">
                <Button size="sm" variant="secondary">
                  Profile & Security
                </Button>
              </Link>
              <Button variant="secondary" size="sm" onClick={handleLogout} disabled={submitting}>
                {submitting ? 'Signing out...' : 'Sign out'}
              </Button>
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-[#111318]">
              Active Sessions ({sessions.length})
            </h2>
            {formattedError ? <ApiErrorBanner error={errorObj} title="Session error" /> : null}
            {sessions.length === 0 ? (
              <p className="text-sm text-[#525866]">No active sessions found.</p>
            ) : (
              <div className="space-y-2">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E7EB] bg-[#F6F7F8] p-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#111318]">
                        {s.userAgent ?? 'Browser session'}
                      </p>
                      <p className="text-xs text-[#525866]">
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
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#111318]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#111318]">Change Password</h2>
            </div>
            <form onSubmit={handleChangePassword} className="space-y-3">
              <input
                type="password"
                required
                placeholder="Current password"
                aria-label="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-full border border-[#E5E7EB] bg-[#F6F7F8] px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="New password (min 8 chars)"
                aria-label="New password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-full border border-[#E5E7EB] bg-[#F6F7F8] px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Confirm new password"
                aria-label="Confirm new password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                className="w-full rounded-full border border-[#E5E7EB] bg-[#F6F7F8] px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
              />
              <Button type="submit" size="sm" disabled={submitting}>
                Update password
              </Button>
            </form>
          </Card>
        </div>
      ) : (
        <Card className="max-w-lg space-y-5">
          <div className="flex flex-wrap gap-2 border-b border-[#E5E7EB] pb-3">
            <Button
              variant={mode === 'login' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => switchMode('login')}
            >
              Sign in
            </Button>
            <Button
              variant={mode === 'register' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => switchMode('register')}
            >
              Create account
            </Button>
            <Button
              variant={mode === 'forgot' || mode === 'reset' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => switchMode('forgot')}
            >
              Reset password
            </Button>
          </div>

          {formattedError ? (
            <StateNotice
              kind="error"
              title={
                isDuplicateEmailError
                  ? 'Account already exists with this email'
                  : 'Authentication error'
              }
              description={formattedError}
              action={
                isDuplicateEmailError ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      onClick={() => switchMode('login')}
                    >
                      Switch to Sign in
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setForgotEmail(email.trim().toLowerCase());
                        switchMode('forgot');
                      }}
                    >
                      Reset password
                    </Button>
                  </div>
                ) : undefined
              }
            />
          ) : null}

          {mode === 'forgot' ? (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-[#111318]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-[#111318]">Forgot your password?</h2>
                </div>
                <p className="text-xs leading-relaxed text-[#525866]">
                  Enter your account email and we&apos;ll send a single-use password reset link valid
                  for 30 minutes.
                </p>
              </div>

              <div>
                <label htmlFor="forgot-email" className="block text-sm font-medium text-[#111318]">
                  Email address
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={forgotEmail}
                  onChange={(e) => {
                    setForgotEmail(e.target.value);
                    if (errorObj) setErrorObj(null);
                  }}
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-full border border-[#E5E7EB] bg-[#F6F7F8] px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Sending link...' : 'Send reset link'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => switchMode('login')}
                >
                  Back to Sign in
                </Button>
              </div>
            </form>
          ) : mode === 'reset' ? (
            <form onSubmit={handleResetSubmit} className="space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[#111318]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-[#111318]">Set a new password</h2>
                </div>
                <p className="text-xs leading-relaxed text-[#525866]">
                  Choose a strong password (minimum 8 characters). Submitting revokes all previous
                  sessions.
                </p>
              </div>

              {!resetToken ? (
                <div>
                  <label htmlFor="reset-token" className="block text-sm font-medium text-[#111318]">
                    Reset token
                  </label>
                  <input
                    id="reset-token"
                    type="text"
                    required
                    minLength={32}
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Paste token from reset link"
                    className="mt-1 w-full rounded-full border border-[#E5E7EB] bg-[#F6F7F8] px-4 py-2 font-mono text-xs text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                  />
                </div>
              ) : null}

              <div>
                <label htmlFor="reset-new-password" className="block text-sm font-medium text-[#111318]">
                  New password
                </label>
                <div className="relative mt-1">
                  <input
                    id="reset-new-password"
                    type={showResetPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={resetPassword}
                    onChange={(e) => {
                      setResetPassword(e.target.value);
                      if (errorObj) setErrorObj(null);
                    }}
                    className="w-full rounded-full border border-[#E5E7EB] bg-[#F6F7F8] py-2 pl-4 pr-11 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowResetPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#525866] hover:bg-[#E5E7EB]/60 hover:text-[#111318]"
                  >
                    {showResetPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-sm font-medium text-[#111318]"
                >
                  Confirm new password
                </label>
                <input
                  id="reset-confirm-password"
                  type={showResetPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmResetPassword}
                  onChange={(e) => {
                    setConfirmResetPassword(e.target.value);
                    if (errorObj) setErrorObj(null);
                  }}
                  className="mt-1 w-full rounded-full border border-[#E5E7EB] bg-[#F6F7F8] px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </div>

              <Button type="submit" disabled={submitting}>
                {submitting ? 'Updating...' : 'Reset password'}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && referrerHandle ? (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#B6E13D] bg-[#EBFAC2]/70 px-3.5 py-2 text-xs text-[#111318]">
                  <span className="font-semibold">Invited by @{referrerHandle}</span>
                  <span>+1 Sprint Credit unlocks once your 1st finding is verified</span>
                </div>
              ) : null}

              {mode === 'register' && (
                <div>
                  <label htmlFor="displayName" className="block text-sm font-medium text-[#111318]">
                    Display name
                  </label>
                  <input
                    id="displayName"
                    type="text"
                    required
                    minLength={2}
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => {
                      setDisplayName(e.target.value);
                      if (errorObj) setErrorObj(null);
                    }}
                    className="mt-1 w-full rounded-full border border-[#E5E7EB] bg-[#F6F7F8] px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="email" className="block text-sm font-medium text-[#111318]">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorObj) setErrorObj(null);
                  }}
                  className="mt-1 w-full rounded-full border border-[#E5E7EB] bg-[#F6F7F8] px-4 py-2 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="password" className="block text-sm font-medium text-[#111318]">
                    Password
                  </label>
                  {mode === 'login' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setForgotEmail(email.trim().toLowerCase());
                        switchMode('forgot');
                      }}
                      className="text-xs font-medium text-[#111318] hover:underline"
                    >
                      Forgot password?
                    </button>
                  ) : null}
                </div>
                <div className="relative mt-1">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorObj) setErrorObj(null);
                    }}
                    className="w-full rounded-full border border-[#E5E7EB] bg-[#F6F7F8] py-2 pl-4 pr-11 text-sm text-[#111318] focus:border-[#111318] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#525866] hover:bg-[#E5E7EB]/60 hover:text-[#111318]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button type="submit" disabled={submitting}>
                  {submitting
                    ? 'Submitting...'
                    : mode === 'register'
                      ? 'Create account'
                      : 'Sign in'}
                </Button>
                <span className="inline-flex items-center gap-1 text-xs text-[#525866]">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  HttpOnly session cookie
                </span>
              </div>
            </form>
          )}
        </Card>
      )}
    </div>
  );
}
