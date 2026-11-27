import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { performance } from 'node:perf_hooks';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService (Argon2id, Session Lifecycle & Password Flows)', () => {
  it('hashes and verifies passwords asynchronously with Argon2id without blocking the event loop', async () => {
    const service = new AuthService({} as PrismaService);
    const hash = await service.hashPassword('Str0ngPassw0rd!');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(service.verifyPassword('Str0ngPassw0rd!', hash)).resolves.toBe(true);
    await expect(service.verifyPassword('WrongPassword!', hash)).resolves.toBe(false);

    // Event-loop lag benchmark under 4 concurrent Argon2id hashes
    let maxLagMs = 0;
    let lastTick = performance.now();
    const ticker = setInterval(() => {
      const now = performance.now();
      const lag = now - lastTick - 10;
      if (lag > maxLagMs) maxLagMs = lag;
      lastTick = now;
    }, 10);

    await Promise.all([
      service.hashPassword('ConcurrentPass1!'),
      service.hashPassword('ConcurrentPass2!'),
      service.hashPassword('ConcurrentPass3!'),
      service.hashPassword('ConcurrentPass4!'),
    ]);
    clearInterval(ticker);

    console.info(`[benchmark] 4x concurrent Argon2id max event-loop lag: ${maxLagMs.toFixed(2)}ms`);
    expect(maxLagMs).toBeLessThan(250);
  });

  it('registers user with forced MEMBER role and rejects duplicate emails', async () => {
    const createUser = vi.fn().mockResolvedValue({
      id: 'user-1',
      email: 'alice@example.com',
      role: 'MEMBER',
      profile: { id: 'prof-1', displayName: 'Alice' },
    });
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'user-1' }),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({ user: { create: createUser } }),
      ),
      session: {
        create: vi.fn().mockResolvedValue({ id: 'sess-1' }),
      },
    } as unknown as PrismaService;

    const service = new AuthService(prisma);
    const result = await service.register({
      email: 'Alice@Example.com',
      password: 'Str0ngPassw0rd!',
      displayName: 'Alice',
    });

    expect(createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'alice@example.com',
          role: 'MEMBER',
        }),
      }),
    );
    expect(result.token.length).toBeGreaterThanOrEqual(32);

    await expect(
      service.register({
        email: 'alice@example.com',
        password: 'Str0ngPassw0rd!',
        displayName: 'Alice',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects idle-expired sessions and revokes them', async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const staleDate = new Date(Date.now() - 25 * 60 * 60 * 1000);
    const prisma = {
      session: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'sess-idle',
          revokedAt: null,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
          lastSeenAt: staleDate,
          user: { id: 'u1', email: 'u1@example.com', role: 'MEMBER', isActive: true, deletedAt: null },
        }),
        updateMany,
      },
    } as unknown as PrismaService;

    const service = new AuthService(prisma);
    await expect(service.authenticateToken('opaque-token-1234567890')).resolves.toBeNull();
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it('invalidates all old sessions and issues a new rotated token on changePassword', async () => {
    const serviceForHash = new AuthService({} as PrismaService);
    const oldHash = await serviceForHash.hashPassword('OldPassw0rd!');
    const sessionUpdateMany = vi.fn().mockResolvedValue({ count: 2 });
    const sessionCreate = vi.fn().mockResolvedValue({ id: 'sess-new' });

    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({ id: 'u1', passwordHash: oldHash, isActive: true }),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          user: { update: vi.fn() },
          session: { updateMany: sessionUpdateMany, create: sessionCreate },
        }),
      ),
    } as unknown as PrismaService;

    const service = new AuthService(prisma);
    const res = await service.changePassword('u1', {
      currentPassword: 'OldPassw0rd!',
      newPassword: 'NewStr0ngPassw0rd!',
    });

    expect(res.changed).toBe(true);
    expect(res.token.length).toBeGreaterThanOrEqual(32);
    expect(sessionUpdateMany).toHaveBeenCalledTimes(1);
    expect(sessionCreate).toHaveBeenCalledTimes(1);
  });

  it('returns non-enumerating password reset response and enforces single-use reset tokens', async () => {
    const prismaMissing = {
      user: { findUnique: vi.fn().mockResolvedValue(null) },
      passwordResetToken: { findUnique: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    const service = new AuthService(prismaMissing);
    const reqRes = await service.requestPasswordReset({ email: 'unknown@example.com' });
    expect(reqRes.accepted).toBe(true);

    await expect(
      service.confirmPasswordReset({
        token: 'invalid-or-used-reset-token-12345',
        newPassword: 'NewStr0ngPassw0rd!',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.login({ email: 'unknown@example.com', password: 'password' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
