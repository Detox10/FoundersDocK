export const SESSION_COOKIE_NAME_DEV = 'innovanta_session';
export const SESSION_COOKIE_NAME_PROD = '__Host-innovanta_session';
export const CSRF_COOKIE_NAME = 'innovanta_csrf';

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_IDLE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export const SESSION_TOUCH_INTERVAL_MS = 5 * 60 * 1000;
export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: string;
  sessionId?: string;
}

export interface AuthenticatedRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  user?: AuthenticatedUser;
}

export interface CookieResponseLike {
  setHeader(name: string, value: string | string[]): void;
}

export function getSessionCookieName(): string {
  return process.env.NODE_ENV === 'production'
    ? SESSION_COOKIE_NAME_PROD
    : SESSION_COOKIE_NAME_DEV;
}

export function extractSessionCookie(cookies: Record<string, string>): string | undefined {
  return cookies[getSessionCookieName()] ?? cookies[SESSION_COOKIE_NAME_DEV];
}

export function parseCookieHeader(header: string | string[] | undefined): Record<string, string> {
  const raw = Array.isArray(header) ? header.join('; ') : header;
  if (!raw) return {};

  const cookies: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function serializeSessionCookie(token: string, maxAgeSeconds: number): string {
  const isProd = process.env.NODE_ENV === 'production';
  const name = getSessionCookieName();
  const attrs = [
    `${name}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isProd) {
    attrs.push('Secure');
  }
  return attrs.join('; ');
}

export function serializeCsrfCookie(token: string, maxAgeSeconds: number): string {
  const isProd = process.env.NODE_ENV === 'production';
  const attrs = [
    `${CSRF_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isProd) {
    attrs.push('Secure');
  }
  return attrs.join('; ');
}
