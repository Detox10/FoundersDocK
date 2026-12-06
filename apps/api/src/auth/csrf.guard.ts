import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import {
  CSRF_COOKIE_NAME,
  extractSessionCookie,
  parseCookieHeader,
  type AuthenticatedRequest,
} from './auth.constants';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Enforces Origin/Referer and double-submit CSRF token validation on
 * cookie-authenticated state-changing requests.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const method = (req.method ?? 'GET').toUpperCase();
    if (SAFE_METHODS.has(method)) {
      return true;
    }

    const allowedOrigins = (process.env.WEB_ORIGIN ?? 'http://localhost:3000')
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    if (process.env.NODE_ENV !== 'production' && allowedOrigins.includes('http://localhost:3000')) {
      allowedOrigins.push('http://127.0.0.1:3000');
    }
    const originHeader = this.firstHeader(req.headers?.origin)?.replace(/\/+$/, '');
    if (originHeader && !allowedOrigins.includes(originHeader)) {
      throw new ForbiddenException({
        code: 'CSRF_ORIGIN_MISMATCH',
        message: 'Request origin is not allowed.',
      });
    }

    const cookies = parseCookieHeader(req.headers?.cookie);
    const sessionCookie = extractSessionCookie(cookies);
    if (!sessionCookie) {
      return true;
    }

    const csrfCookie = cookies[CSRF_COOKIE_NAME];
    const csrfHeader = this.firstHeader(req.headers?.['x-csrf-token']);
    if (!csrfCookie || !csrfHeader) {
      throw new ForbiddenException({
        code: 'CSRF_TOKEN_MISSING',
        message: 'Missing CSRF token.',
      });
    }

    const a = Buffer.from(csrfCookie);
    const b = Buffer.from(csrfHeader);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new ForbiddenException({
        code: 'CSRF_TOKEN_INVALID',
        message: 'Invalid CSRF token.',
      });
    }

    return true;
  }

  private firstHeader(val: string | string[] | undefined): string | undefined {
    if (Array.isArray(val)) return val[0]?.trim();
    return val?.trim();
  }
}
