import { Injectable, NestMiddleware } from '@nestjs/common';

export interface PrivateCacheRequestLike {
  originalUrl?: string;
  url?: string;
}

export interface PrivateCacheResponseLike {
  getHeader?(name: string): unknown;
  setHeader(name: string, value: string): void;
}

const PRIVATE_PREFIXES = [
  '/api/v1/auth',
  '/api/v1/users/me',
  '/api/v1/profiles/me',
  '/api/v1/messages',
  '/api/v1/conversations',
  '/api/v1/notifications',
  '/api/v1/projects/mine',
  '/api/v1/projects/github',
  '/api/v1/moderation',
  '/api/v1/reports',
  '/api/v1/validation/credits',
  '/api/v1/validation/momentum',
] as const;

export function isPrivateNoStorePath(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false;
  const path = rawUrl.split('?')[0]?.toLowerCase() ?? '';
  if (!path) return false;
  if (path === '/api/v1/cohorts' || path === '/api/v1/cohorts/join') {
    return true;
  }
  return PRIVATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/**
 * Sets Cache-Control: no-store, private & Pragma: no-cache on authenticated/private
 * endpoints without overriding explicit public caching headers on SVG badges.
 */
@Injectable()
export class PrivateCacheControlMiddleware implements NestMiddleware {
  use(req: PrivateCacheRequestLike, res: PrivateCacheResponseLike, next: () => void): void {
    const rawUrl = req.originalUrl ?? req.url;
    if (isPrivateNoStorePath(rawUrl)) {
      const existing = typeof res.getHeader === 'function' ? res.getHeader('Cache-Control') : undefined;
      if (!existing) {
        res.setHeader('Cache-Control', 'no-store, private');
        res.setHeader('Pragma', 'no-cache');
      }
    }
    next();
  }
}
