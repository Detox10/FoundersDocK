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
  Input,
  PageHeader,
  ProfileHeaderSkeleton,
  StateNotice,
  Tabs,
} from '@innovanta/ui';
import { ApiErrorBanner } from '../../../components/ApiErrorBanner';
import { useToast } from '../../../components/ToastProvider';
import { API_BASE_URL, ApiClientError, apiFetch, formatApiError } from '../../../lib/api';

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

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  provider_not_configured: 'One-click social sign-in is currently unavailable. Please continue with email.',
  oauth_cancelled: 'Sign-in with your provider was cancelled. Retry below or use email sign-in.',
  access_denied: 'Permission was denied during social sign-in. Retry below or continue with email.',
  invalid_state: 'Your sign-in session expired before returning. Please try again.',
  email_not_verified: 'Your provider account must have a verified email address to sign in.',
  account_disabled: 'This account is inactive or unavailable.',
  oauth_failed: 'OAuth sign-in could not be completed. Please try again or continue with email.',
};

function GoogleMark() {
  return (
    <svg className="h-4 w-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12.24 10.285V14.4h6.806c-.275 1.765-2.056 5.174-6.806 5.174-4.095 0-7.439-3.389-7.439-7.574s3.345-7.574 7.439-7.574c2.33 0 3.891.989 4.785 1.849l3.254-3.138C18.189 1.186 15.479 0 12.24 0c-6.635 0-12 5.365-12 12s5.365 12 12 12c6.926 0 11.52-4.869 11.52-11.726 0-.788-.085-1.39-.189-1.989H12.24Z" />
    </svg>
  );
}

function GithubMark() {
  return (
    <svg className="h-4 w-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.64 3.01 8.57 7.18 9.96.52.1.71-.23.71-.5 0-.25-.01-.9-.01-1.77-2.92.63-3.54-1.41-3.54-1.41-.48-1.21-1.17-1.53-1.17-1.53-.95-.65.07-.64.07-.64 1.05.07 1.61 1.08 1.61 1.08.94 1.6 2.46 1.14 3.06.87.09-.68.37-1.14.67-1.4-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.08 1.08-2.82-.11-.26-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08A10.06 10.06 0 0 1 12 6.58c.89 0 1.79.12 2.63.35 2.01-1.36 2.89-1.08 2.89-1.08.57 1.45.21 2.52.1 2.78.67.74 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.33.72.97.72 1.96 0 1.42-.01 2.56-.01 2.91 0 .28.19.61.72.5A10.5 10.5 0 0 0 22.5 12c0-5.8-4.7-10.5-10.5-10.5Z"
      />
    </svg>
  );
}

function AuthResetParamsWatcher({
  onResetToken,
  onRefHandle,
  onRegisterMode,
  onOAuthError,
}: {
  onResetToken: (token: string) => void;
  onRefHandle: (ref: string) => void;
  onRegisterMode: () => void;
  onOAuthError: (message: string) => void;
}) {
  const searchParams = useSearchParams();
  useEffect(() => {
    const modeParam = searchParams.get('mode');
    const tokenParam = searchParams.get('token')?.trim();
    const refParam = sanitizeRefHandle(searchParams.get('ref'));
    const oauthError = searchParams.get('oauthError')?.trim();
    if (refParam) {
      try {
        window.sessionStorage.setItem(REFERRAL_STORAGE_KEY, refParam);
      } catch {
        // Ignore storage errors
      }
      onRefHandle(refParam);
    }
    if (oauthError) {
      onOAuthError(
        OAUTH_ERROR_MESSAGES[oauthError] ??
          OAUTH_ERROR_MESSAGES.oauth_failed ??
          'OAuth sign-in could not be completed. Please try again or continue with email.',
      );
    }
    if (modeParam === 'reset' && tokenParam) {
      onResetToken(tokenParam);
    } else if (modeParam === 'register') {
      onRegisterMode();
    }
  }, [searchParams, onResetToken, onRefHandle, onRegisterMode, onOAuthError]);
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
  const [providers, setProviders] = useState<{
    google: boolean;
    github: boolean;
    callbackUrls?: { google: string; github: string };
  }>({
    google: false,
    github: false,
  });
  const [isLocalhost, setIsLocalhost] = useState(false);
  const [oauthNotice, setOauthNotice] = useState<string | null>(null);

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

  const handleOAuthErrorParam = useCallback((message: string) => {
    setErrorObj(new Error(message));
  }, []);

  useEffect(() => {
    try {
      const saved = sanitizeRefHandle(window.sessionStorage.getItem(REFERRAL_STORAGE_KEY));
      if (saved) setReferrerHandle(saved);
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    setIsLocalhost(
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1',
    );
    let active = true;
    apiFetch<{
      google: boolean;
      github: boolean;
      callbackUrls?: { google: string; github: string };
    }>('/auth/providers')
      .then((res) => {
        if (active) setProviders(res);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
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
        tone: 'default',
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
        tone: 'proof',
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
        tone: 'proof',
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

  function handleOAuthClick(provider: 'google' | 'github') {
    setOauthNotice(null);
    if (!providers[provider]) {
      if (isLocalhost) {
        setOauthNotice(
          'Local dev setup: add GOOGLE_CLIENT_ID / GITHUB_CLIENT_ID in .env to enable 1-click OAuth.',
        );
      }
      return;
    }
    window.location.assign(`${API_BASE_URL}/auth/oauth/${provider}`);
  }

  const showGoogleButton = providers.google || isLocalhost;
  const showGithubButton = providers.github || isLocalhost;
  const showOAuthSection =
    (mode === 'login' || mode === 'register') && (showGoogleButton || showGithubButton);

  return (
    <div className="space-y-6">
      <Suspense fallback={null}>
        <AuthResetParamsWatcher
          onResetToken={handleResetTokenParam}
          onRefHandle={handleRefParam}
          onRegisterMode={handleRegisterModeParam}
          onOAuthError={handleOAuthErrorParam}
        />
      </Suspense>

      <PageHeader
        title="Account & Session"
        description="Sign in or create your account in seconds to validate products and earn verified proof."
        badge={
          <Badge tone="default" dot>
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
                  <h2 className="truncate text-lg font-semibold text-ink">
                    {user.profile?.displayName ?? user.email}
                  </h2>
                  <p className="truncate text-sm text-inkMuted">
                    {user.email} · Role: {user.role}
                  </p>
                </div>
              </div>
              <Badge tone="proof" dot>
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
                  Profile &amp; Security
                </Button>
              </Link>
              <Button variant="secondary" size="sm" onClick={handleLogout} disabled={submitting}>
                {submitting ? 'Signing out...' : 'Sign out'}
              </Button>
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-ink">
              Active Sessions ({sessions.length})
            </h2>
            {formattedError ? <ApiErrorBanner error={errorObj} title="Session error" /> : null}
            {sessions.length === 0 ? (
              <p className="text-sm text-inkMuted">No active sessions found.</p>
            ) : (
              <div className="space-y-2">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surfaceRaised p-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">
                        {s.userAgent ?? 'Browser session'}
                      </p>
                      <p className="text-xs text-inkMuted">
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
              <ShieldCheck className="h-4 w-4 text-accentText" aria-hidden="true" />
              <h2 className="text-base font-semibold text-ink">Change Password</h2>
            </div>
            <form onSubmit={handleChangePassword} className="space-y-3">
              <Input
                type="password"
                required
                placeholder="Current password"
                aria-label="Current password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
              <Input
                type="password"
                required
                minLength={8}
                placeholder="New password (min 8 chars)"
                aria-label="New password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <Input
                type="password"
                required
                minLength={8}
                placeholder="Confirm new password"
                aria-label="Confirm new password"
                autoComplete="new-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
              />
              <Button type="submit" size="sm" disabled={submitting}>
                Update password
              </Button>
            </form>
          </Card>
        </div>
      ) : (
        <Card className="max-w-lg space-y-5">
          <div className="border-b border-border pb-3">
            <Tabs
              layoutId="auth-mode-tabs"
              ariaLabel="Account actions"
              activeId={mode === 'reset' ? 'forgot' : mode}
              onChange={(id) => switchMode(id as AuthMode)}
              tabs={[
                { id: 'login', label: 'Sign in' },
                { id: 'register', label: 'Create account' },
                { id: 'forgot', label: 'Reset password' },
              ]}
            />
          </div>

          {showOAuthSection ? (
            <div className="space-y-3">
              <div
                className={`grid gap-2.5 ${showGoogleButton && showGithubButton ? 'sm:grid-cols-2' : 'grid-cols-1'}`}
              >
                {showGoogleButton ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() => handleOAuthClick('google')}
                    title={
                      providers.google
                        ? 'Continue with Google'
                        : isLocalhost
                          ? 'Local dev setup: configure Google OAuth in .env'
                          : 'Continue with Google'
                    }
                    className="w-full"
                  >
                    <GoogleMark />
                    <span>Continue with Google</span>
                  </Button>
                ) : null}
                {showGithubButton ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() => handleOAuthClick('github')}
                    title={
                      providers.github
                        ? 'Continue with GitHub'
                        : isLocalhost
                          ? 'Local dev setup: configure GitHub OAuth in .env'
                          : 'Continue with GitHub'
                    }
                    className="w-full"
                  >
                    <GithubMark />
                    <span>Continue with GitHub</span>
                  </Button>
                ) : null}
              </div>
              {isLocalhost && oauthNotice ? (
                <p className="rounded-lg border border-border bg-surfaceRaised px-3 py-2 text-xs text-inkMuted">
                  {oauthNotice}
                </p>
              ) : null}
              {isLocalhost && (!providers.google || !providers.github) && providers.callbackUrls ? (
                <details className="rounded-lg border border-border bg-surfaceRaised px-3 py-2 text-xs text-inkMuted">
                  <summary className="cursor-pointer font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                    Local OAuth callback URLs (dev setup)
                  </summary>
                  <div className="mt-2 space-y-1 font-mono text-[11px] text-inkMuted">
                    <p className="break-all">Google: {providers.callbackUrls.google}</p>
                    <p className="break-all">GitHub: {providers.callbackUrls.github}</p>
                  </div>
                </details>
              ) : null}
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-border" />
                <span className="mx-3 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-inkMuted">
                  or continue with email
                </span>
                <div className="flex-grow border-t border-border" />
              </div>
            </div>
          ) : null}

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
                  <Mail className="h-4 w-4 text-accentText" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-ink">Forgot your password?</h2>
                </div>
                <p className="text-xs leading-relaxed text-inkMuted">
                  Enter your account email and we&apos;ll send a single-use password reset link valid
                  for 30 minutes.
                </p>
              </div>

              <Input
                id="forgot-email"
                label="Email address"
                type="email"
                required
                autoComplete="email"
                value={forgotEmail}
                onChange={(e) => {
                  setForgotEmail(e.target.value);
                  if (errorObj) setErrorObj(null);
                }}
                placeholder="you@example.com"
              />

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
                  <KeyRound className="h-4 w-4 text-accentText" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-ink">Set a new password</h2>
                </div>
                <p className="text-xs leading-relaxed text-inkMuted">
                  Choose a strong password (minimum 8 characters). Submitting revokes all previous
                  sessions.
                </p>
              </div>

              {!resetToken ? (
                <Input
                  id="reset-token"
                  label="Reset token"
                  type="text"
                  required
                  minLength={32}
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste token from reset link"
                  className="font-mono text-xs"
                />
              ) : null}

              <Input
                id="reset-new-password"
                label="New password"
                type={showResetPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={resetPassword}
                onChange={(e) => {
                  setResetPassword(e.target.value);
                  if (errorObj) setErrorObj(null);
                }}
                trailingSlot={
                  <button
                    type="button"
                    aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowResetPassword((prev) => !prev)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full text-inkMuted transition-colors hover:bg-surfaceRaised hover:text-ink"
                  >
                    {showResetPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                }
              />

              <Input
                id="reset-confirm-password"
                label="Confirm new password"
                type={showResetPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmResetPassword}
                onChange={(e) => {
                  setConfirmResetPassword(e.target.value);
                  if (errorObj) setErrorObj(null);
                }}
              />

              <Button type="submit" disabled={submitting}>
                {submitting ? 'Updating...' : 'Reset password'}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && referrerHandle ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-proof/40 bg-proofSoft px-3.5 py-2 text-xs text-proofText">
                  <span className="font-semibold">Invited by @{referrerHandle}</span>
                  <span>+1 Sprint Credit unlocks once your 1st finding is verified</span>
                </div>
              ) : null}

              {mode === 'register' ? (
                <Input
                  id="displayName"
                  label="Display name"
                  type="text"
                  required
                  minLength={2}
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    if (errorObj) setErrorObj(null);
                  }}
                />
              ) : null}

              <Input
                id="email"
                label="Email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorObj) setErrorObj(null);
                }}
              />

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="password" className="block text-xs font-medium text-ink">
                    Password
                  </label>
                  {mode === 'login' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setForgotEmail(email.trim().toLowerCase());
                        switchMode('forgot');
                      }}
                      className="text-xs font-medium text-accentText hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      Forgot password?
                    </button>
                  ) : null}
                </div>
                <Input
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
                  trailingSlot={
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full text-inkMuted transition-colors hover:bg-surfaceRaised hover:text-ink"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  }
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button type="submit" disabled={submitting}>
                  {submitting
                    ? 'Submitting...'
                    : mode === 'register'
                      ? 'Create account'
                      : 'Sign in'}
                </Button>
                <span className="inline-flex items-center gap-1 text-xs text-inkMuted">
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
