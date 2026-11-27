import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuthService } from './auth.service';
import { SessionAuthGuard } from './session-auth.guard';

function createContext(cookieHeader?: string) {
  const request: { headers: Record<string, string>; user?: unknown } = {
    headers: cookieHeader ? { cookie: cookieHeader } : {},
  };
  const ctx = {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
  return { ctx, request };
}

describe('SessionAuthGuard', () => {
  it('throws UnauthorizedException when session cookie is missing or invalid', async () => {
    const authService = {
      authenticateToken: vi.fn().mockResolvedValue(null),
    } as unknown as AuthService;
    const guard = new SessionAuthGuard(authService);
    const { ctx } = createContext();

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('fails closed with UnauthorizedException when AuthService is undefined', async () => {
    const guard = new SessionAuthGuard(undefined);
    const { ctx } = createContext('innovanta_session=tok.sig');

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('attaches authenticated user when session cookie is valid', async () => {
    const authService = {
      authenticateToken: vi.fn().mockResolvedValue({
        id: 'user-1',
        email: 'alice@example.com',
        role: 'MEMBER',
      }),
    } as unknown as AuthService;
    const guard = new SessionAuthGuard(authService);
    const { ctx, request } = createContext('innovanta_session=tok.sig');

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request.user).toEqual({
      id: 'user-1',
      email: 'alice@example.com',
      role: 'MEMBER',
    });
  });
});
