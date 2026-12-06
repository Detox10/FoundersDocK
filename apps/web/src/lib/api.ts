import type { ApiErrorDetail, ApiErrorEnvelope } from '@innovanta/api-contracts';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:4000/api/v1';

export interface CursorPage<T> {
  items: T[];
  nextCursor?: string | null;
  page?: number;
  limit?: number;
  total?: number;
}

export function buildQueryPath(
  basePath: string,
  params: Record<string, string | number | undefined | null>,
): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      qs.set(key, String(value).trim());
    }
  }
  const encoded = qs.toString();
  return encoded ? `${basePath}?${encoded}` : basePath;
}

const MUTATING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: ApiErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

function readCsrfCookie(): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const match = document.cookie
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith('innovanta_csrf='));
  return match ? decodeURIComponent(match.slice('innovanta_csrf='.length)) : undefined;
}

async function ensureCsrfToken(): Promise<string | undefined> {
  const existing = readCsrfCookie();
  if (existing) return existing;
  if (typeof window === 'undefined') return undefined;

  try {
    const res = await fetch(`${API_BASE_URL}/auth/csrf`, { credentials: 'include' });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { csrfToken?: string };
    return data.csrfToken;
  } catch {
    return undefined;
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const method = (init.method ?? 'GET').toUpperCase();
  if (MUTATING_METHODS.has(method) && !headers.has('X-CSRF-Token')) {
    const csrf = await ensureCsrfToken();
    if (csrf) {
      headers.set('X-CSRF-Token', csrf);
    }
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    let envelope: ApiErrorEnvelope | undefined;
    try {
      envelope = (await response.json()) as ApiErrorEnvelope;
    } catch {
      envelope = undefined;
    }

    throw new ApiClientError(
      response.status,
      envelope?.error?.code ?? `HTTP_${response.status}`,
      envelope?.error?.message ?? `Request failed (${response.status})`,
      envelope?.error?.details ?? [],
    );
  }

  return (await response.json()) as T;
}

export function isAuthRequiredError(err: unknown): boolean {
  return (
    err instanceof ApiClientError &&
    err.code !== 'INVALID_CREDENTIALS' &&
    (err.status === 401 || err.code === 'UNAUTHORIZED')
  );
}

export function isNetworkOfflineError(err: unknown): boolean {
  if (err instanceof ApiClientError) {
    return (
      err.status === 0 ||
      err.status === 502 ||
      err.status === 503 ||
      err.status === 504 ||
      (err.status === 500 && err.code === 'HTTP_500')
    );
  }
  if (err instanceof TypeError) return true;
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('econnrefused') ||
      msg.includes('unable to reach api server')
    );
  }
  return false;
}

export function formatApiError(err: unknown): string {
  if (err instanceof ApiClientError) {
    if (err.details.length > 0) {
      return `${err.message} (${err.details.map((d) => (d.field ? `${d.field}: ${d.message}` : d.message)).join(', ')})`;
    }
    return err.message;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return 'Unable to reach API server.';
}
