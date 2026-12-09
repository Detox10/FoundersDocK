import {
  BadRequestException,
  ConflictException,
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deleteAccountSchema, updateProfileSchema } from '@innovanta/validators';
import type { CacheService } from '../cache/cache.service';
import { loadEnvFiles } from '../config/load-env';
import type { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import type { PasswordResetMailer } from './password-reset-mailer';

describe('AuthService (Argon2id, Session Lifecycle, Password Flows & Account Deletion)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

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

  it('keeps sessions valid after 2 days (48h) and 10 days idle, and revokes only after 14+ days idle', async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const update = vi.fn().mockResolvedValue({ id: 'sess-active' });
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    const fifteenDaysAgo = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000);

    const prisma = {
      session: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({
            id: 'sess-2d',
            revokedAt: null,
            expiresAt: new Date(Date.now() + 28 * 24 * 60 * 60 * 1000),
            lastSeenAt: twoDaysAgo,
            user: { id: 'u1', email: 'u1@example.com', role: 'MEMBER', isActive: true, deletedAt: null },
          })
          .mockResolvedValueOnce({
            id: 'sess-10d',
            revokedAt: null,
            expiresAt: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
            lastSeenAt: tenDaysAgo,
            user: { id: 'u1', email: 'u1@example.com', role: 'MEMBER', isActive: true, deletedAt: null },
          })
          .mockResolvedValueOnce({
            id: 'sess-idle-15d',
            revokedAt: null,
            expiresAt: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
            lastSeenAt: fifteenDaysAgo,
            user: { id: 'u1', email: 'u1@example.com', role: 'MEMBER', isActive: true, deletedAt: null },
          }),
        update,
        updateMany,
      },
    } as unknown as PrismaService;

    const service = new AuthService(prisma);

    const user2d = await service.authenticateToken('opaque-token-1234567890');
    expect(user2d?.id).toBe('u1');

    const user10d = await service.authenticateToken('opaque-token-1234567890');
    expect(user10d?.id).toBe('u1');
    expect(update).toHaveBeenCalledTimes(2);
    expect(updateMany).not.toHaveBeenCalled();

    await expect(service.authenticateToken('opaque-token-1234567890')).resolves.toBeNull();
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it('FDK-AUTH-FIX-003: loadEnvFiles loads .env files in priority order without overriding existing process.env', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fdk-env-test-'));
    try {
      const apiEnvPath = join(dir, 'api.env');
      const rootEnvPath = join(dir, 'root.env');
      writeFileSync(
        apiEnvPath,
        '# comment\nGOOGLE_CLIENT_ID="api-google-id"\nSHELL_VAR=from-api-file\n',
        'utf8',
      );
      writeFileSync(
        rootEnvPath,
        "GOOGLE_CLIENT_ID='root-google-id'\nGITHUB_CLIENT_ID=root-github-id\nEMPTY_FALLBACK='loaded-from-root'\n",
        'utf8',
      );

      const targetEnv: Record<string, string | undefined> = {
        SHELL_VAR: 'from-shell',
        EMPTY_FALLBACK: '',
      };

      const loaded = loadEnvFiles([apiEnvPath, rootEnvPath], targetEnv);
      expect(loaded).toEqual([apiEnvPath, rootEnvPath]);
      expect(targetEnv.SHELL_VAR).toBe('from-shell');
      expect(targetEnv.GOOGLE_CLIENT_ID).toBe('api-google-id');
      expect(targetEnv.GITHUB_CLIENT_ID).toBe('root-github-id');
      expect(targetEnv.EMPTY_FALLBACK).toBe('loaded-from-root');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('changePassword rejects wrong currentPassword (401), rejects same password (400), updates hash, and rotates sessions', async () => {
    const helper = new AuthService({} as PrismaService);
    const oldHash = await helper.hashPassword('OldPassw0rd!');
    const sessionUpdateMany = vi.fn().mockResolvedValue({ count: 2 });
    const sessionCreate = vi.fn().mockResolvedValue({ id: 'sess-new' });
    const userUpdate = vi.fn().mockResolvedValue({ id: 'u1' });

    const prisma = {
      user: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ id: 'u1', passwordHash: oldHash, isActive: true, deletedAt: null }),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          user: { update: userUpdate },
          session: { updateMany: sessionUpdateMany, create: sessionCreate },
        }),
      ),
    } as unknown as PrismaService;

    const service = new AuthService(prisma);

    await expect(
      service.changePassword('u1', {
        currentPassword: 'WrongPassword!',
        newPassword: 'NewStr0ngPassw0rd!',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    await expect(
      service.changePassword('u1', {
        currentPassword: 'OldPassw0rd!',
        newPassword: 'OldPassw0rd!',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const res = await service.changePassword('u1', {
      currentPassword: 'OldPassw0rd!',
      newPassword: 'NewStr0ngPassw0rd!',
    });

    expect(res.ok).toBe(true);
    expect(res.changed).toBe(true);
    expect(res.token.length).toBeGreaterThanOrEqual(32);
    expect(userUpdate).toHaveBeenCalledTimes(1);
    expect(sessionUpdateMany).toHaveBeenCalledTimes(1);
    expect(sessionCreate).toHaveBeenCalledTimes(1);
  });

  it('forgotPassword & resetPassword hash tokens with SHA-256, never leak raw tokens, enforce single-use expiry, and revoke all sessions', async () => {
    const helper = new AuthService({} as PrismaService);
    const initialHash = await helper.hashPassword('InitialPass1!');
    const resetTokens = new Map<
      string,
      { id: string; userId: string; tokenHash: string; usedAt: Date | null; expiresAt: Date }
    >();
    let currentPasswordHash = initialHash;
    const revokedSessions = vi.fn().mockResolvedValue({ count: 3 });

    const prisma = {
      user: {
        findUnique: vi.fn(async ({ where }: { where: { email?: string; id?: string } }) => {
          if (where.email === 'alice@example.com') {
            return { id: 'u-alice', email: 'alice@example.com', isActive: true, deletedAt: null };
          }
          return null;
        }),
      },
      passwordResetToken: {
        findUnique: vi.fn(async ({ where }: { where: { tokenHash: string } }) => {
          const rec = resetTokens.get(where.tokenHash);
          if (!rec) return null;
          return {
            ...rec,
            user: { id: 'u-alice', email: 'alice@example.com', isActive: true, deletedAt: null },
          };
        }),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          passwordResetToken: {
            updateMany: vi.fn(
              async ({
                where,
                data,
              }: {
                where: { id?: string; userId?: string; usedAt: null };
                data: { usedAt: Date };
              }) => {
                let count = 0;
                for (const rec of resetTokens.values()) {
                  if (
                    rec.usedAt === null &&
                    (where.id ? rec.id === where.id : rec.userId === where.userId)
                  ) {
                    rec.usedAt = data.usedAt;
                    count += 1;
                  }
                }
                return { count };
              },
            ),
            create: vi.fn(
              async ({
                data,
              }: {
                data: { userId: string; tokenHash: string; expiresAt: Date };
              }) => {
                const entry = {
                  id: `tok-${resetTokens.size + 1}`,
                  userId: data.userId,
                  tokenHash: data.tokenHash,
                  usedAt: null,
                  expiresAt: data.expiresAt,
                };
                resetTokens.set(data.tokenHash, entry);
                return entry;
              },
            ),
          },
          user: {
            update: vi.fn(async ({ data }: { data: { passwordHash: string } }) => {
              currentPasswordHash = data.passwordHash;
              return { id: 'u-alice' };
            }),
          },
          session: {
            updateMany: revokedSessions,
          },
        }),
      ),
    } as unknown as PrismaService;

    const sentUrls: string[] = [];
    const mailer = {
      assertConfiguredForReset: vi.fn(),
      sendPasswordReset: vi.fn(async (_to: string, url: string) => {
        sentUrls.push(url);
      }),
    } as unknown as PasswordResetMailer;

    const service = new AuthService(prisma, mailer);

    // Non-enumerating response for unknown email
    const unknownRes = await service.requestPasswordReset({ email: 'unknown@example.com' });
    expect(unknownRes.ok).toBe(true);
    expect(sentUrls).toHaveLength(0);

    // Known email creates SHA-256 hashed DB token and dispatches URL with raw token
    const knownRes = await service.requestPasswordReset({ email: 'Alice@Example.com' });
    expect(knownRes.ok).toBe(true);
    expect(JSON.stringify(knownRes)).not.toContain('token=');
    expect(sentUrls).toHaveLength(1);

    const issuedUrl = new URL(sentUrls[0]!);
    const rawToken = issuedUrl.searchParams.get('token')!;
    expect(rawToken.length).toBe(64);

    const expectedSha = createHash('sha256').update(rawToken).digest('hex');
    expect(resetTokens.has(expectedSha)).toBe(true);
    expect(resetTokens.has(rawToken)).toBe(false);

    // Confirm valid reset updates password hash and revokes all sessions
    const confirmRes = await service.confirmPasswordReset({
      token: rawToken,
      newPassword: 'ResetPassw0rd!99',
    });
    expect(confirmRes.ok).toBe(true);
    expect(revokedSessions).toHaveBeenCalledTimes(1);
    await expect(service.verifyPassword('ResetPassw0rd!99', currentPasswordHash)).resolves.toBe(
      true,
    );

    // Reusing the same token must fail cleanly
    await expect(
      service.confirmPasswordReset({
        token: rawToken,
        newPassword: 'AnotherPassw0rd!1',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    // Expired token must fail cleanly
    const expiredRaw = 'a'.repeat(64);
    const expiredHash = createHash('sha256').update(expiredRaw).digest('hex');
    resetTokens.set(expiredHash, {
      id: 'tok-expired',
      userId: 'u-alice',
      tokenHash: expiredHash,
      usedAt: null,
      expiresAt: new Date(Date.now() - 1000),
    });
    await expect(
      service.confirmPasswordReset({
        token: expiredRaw,
        newPassword: 'AnotherPassw0rd!1',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns 503 ServiceUnavailableException in production when RESEND_API_KEY is unset', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('RESEND_API_KEY', '');

    const service = new AuthService({
      user: { findUnique: vi.fn() },
    } as unknown as PrismaService);

    await expect(service.requestPasswordReset({ email: 'alice@example.com' })).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('deleteAccount rejects wrong password / invalid confirmation, scrubs PII, deletes sessions, and blocks login & reset', async () => {
    expect(() =>
      deleteAccountSchema.parse({ currentPassword: 'Passw0rd!', confirmation: 'NOPE' }),
    ).toThrow();

    const helper = new AuthService({} as PrismaService);
    const realHash = await helper.hashPassword('MySecretPass1!');

    const userRecord = {
      id: 'u-del-1',
      email: 'bob@example.com',
      passwordHash: realHash,
      role: 'MEMBER',
      isActive: true,
      deletedAt: null as Date | null,
      profile: {
        id: 'p-del-1',
        userId: 'u-del-1',
        displayName: 'Bob Builder',
        username: 'bob_builder',
        headline: 'Shipping stuff',
        bio: 'Private bio',
        location: 'Berlin',
        skills: ['TypeScript'],
        interests: ['AI'],
        websiteUrl: 'https://bob.example.com',
        avatarUrl: 'https://bob.example.com/a.png',
        portfolioUrl: 'https://bob.example.com/work',
        visibility: 'PUBLIC' as 'PUBLIC' | 'CONNECTIONS' | 'PRIVATE',
      },
    };

    const deleteSessions = vi.fn().mockResolvedValue({ count: 2 });
    const deleteResetTokens = vi.fn().mockResolvedValue({ count: 1 });
    const deleteNotifications = vi.fn().mockResolvedValue({ count: 4 });
    const deleteConnections = vi.fn().mockResolvedValue({ count: 1 });
    const cacheDel = vi.fn().mockResolvedValue(undefined);
    const cacheInvalidate = vi.fn().mockResolvedValue(undefined);

    const prisma = {
      user: {
        findUnique: vi.fn(async ({ where }: { where: { id?: string; email?: string } }) => {
          if (where.id === userRecord.id || where.email === userRecord.email) {
            return {
              ...userRecord,
              profile: userRecord.profile ? { ...userRecord.profile } : null,
            };
          }
          return null;
        }),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          session: { deleteMany: deleteSessions },
          passwordResetToken: { deleteMany: deleteResetTokens },
          notification: { deleteMany: deleteNotifications },
          connectionRequest: { deleteMany: deleteConnections },
          user: {
            update: vi.fn(async ({ data }: { data: Partial<typeof userRecord> }) => {
              Object.assign(userRecord, data);
              return userRecord;
            }),
          },
          profile: {
            updateMany: vi.fn(async ({ data }: { data: Partial<typeof userRecord.profile> }) => {
              Object.assign(userRecord.profile, data);
              return { count: 1 };
            }),
          },
        }),
      ),
    } as unknown as PrismaService;

    const cache = {
      del: cacheDel,
      invalidatePrefix: cacheInvalidate,
    } as unknown as CacheService;
    const mailer = {
      assertConfiguredForReset: vi.fn(),
      sendPasswordReset: vi.fn(),
    } as unknown as PasswordResetMailer;

    const service = new AuthService(prisma, mailer, cache);

    await expect(
      service.deleteAccount(userRecord.id, {
        currentPassword: 'WrongPassword!',
        confirmation: 'DELETE',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    await expect(
      service.deleteAccount(userRecord.id, {
        currentPassword: 'MySecretPass1!',
        confirmation: 'WRONG' as 'DELETE',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const deleted = await service.deleteAccount(userRecord.id, {
      currentPassword: 'MySecretPass1!',
      confirmation: 'DELETE',
    });

    expect(deleted.ok).toBe(true);
    expect(deleteSessions).toHaveBeenCalledTimes(1);
    expect(deleteResetTokens).toHaveBeenCalledTimes(1);
    expect(deleteNotifications).toHaveBeenCalledTimes(1);
    expect(deleteConnections).toHaveBeenCalledTimes(1);
    expect(cacheInvalidate).toHaveBeenCalledWith('profile-list', '');

    expect(userRecord.email).toBe('deleted_u-del-1@deleted.foundersdock.invalid');
    expect(userRecord.passwordHash.startsWith('DELETED_ACCOUNT_')).toBe(true);
    expect(userRecord.isActive).toBe(false);
    expect(userRecord.deletedAt).toBeInstanceOf(Date);
    expect(userRecord.profile.displayName).toBe('Deleted User');
    expect(userRecord.profile.username).toBeNull();
    expect(userRecord.profile.headline).toBeNull();
    expect(userRecord.profile.bio).toBeNull();
    expect(userRecord.profile.location).toBeNull();
    expect(userRecord.profile.skills).toEqual([]);
    expect(userRecord.profile.interests).toEqual([]);
    expect(userRecord.profile.visibility).toBe('PRIVATE');

    // Subsequent login & password reset blocked cleanly
    await expect(
      service.login({ email: userRecord.email, password: 'MySecretPass1!' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    await service.requestPasswordReset({ email: userRecord.email });
    expect(mailer.sendPasswordReset).not.toHaveBeenCalled();
  });

  it('lists safe session metadata without tokens, revokes other devices, and rejects cross-user revocations (404)', async () => {
    const now = new Date();
    const deleteManySessions = vi.fn().mockResolvedValueOnce({ count: 2 }).mockResolvedValueOnce({ count: 1 });
    const findUniqueSession = vi
      .fn()
      .mockResolvedValueOnce({ id: 'sess-current', userId: 'u-sess-1' })
      .mockResolvedValueOnce({ id: 'sess-foreign', userId: 'u-other-user' })
      .mockResolvedValueOnce({ id: 'sess-other', userId: 'u-sess-1' });

    const prisma = {
      session: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'sess-current',
            userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0',
            createdAt: now,
            lastSeenAt: now,
            expiresAt: new Date(now.getTime() + 86_400_000),
          },
          {
            id: 'sess-other',
            userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604.1',
            createdAt: now,
            lastSeenAt: now,
            expiresAt: new Date(now.getTime() + 86_400_000),
          },
        ]),
        findUnique: findUniqueSession,
        deleteMany: deleteManySessions,
      },
    } as unknown as PrismaService;

    const service = new AuthService(prisma);

    const listed = await service.listSessions('u-sess-1', 'sess-current');
    expect(listed).toHaveLength(2);
    expect(listed[0]?.isCurrent).toBe(true);
    expect(listed[0]?.deviceLabel).toContain('Chrome on Windows');
    expect(listed[1]?.isCurrent).toBe(false);
    expect(listed[1]?.deviceLabel).toContain('Safari on iOS');
    expect(JSON.stringify(listed)).not.toContain('tokenHash');

    const othersRes = await service.revokeOtherSessions('u-sess-1', 'sess-current');
    expect(othersRes).toEqual({ ok: true, revokedCount: 2 });
    expect(deleteManySessions).toHaveBeenNthCalledWith(1, {
      where: { userId: 'u-sess-1', id: { not: 'sess-current' } },
    });

    await expect(service.revokeSession('sess-current', 'u-sess-1', 'sess-current')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.revokeSession('sess-foreign', 'u-sess-1', 'sess-current'),
    ).rejects.toBeInstanceOf(NotFoundException);

    const ownOtherRes = await service.revokeSession('sess-other', 'u-sess-1', 'sess-current');
    expect(ownOtherRes).toEqual({ ok: true, revoked: true, id: 'sess-other' });
  });

  it('attributes referredByUserId on register for active referrers and silently ignores missing handles', async () => {
    const createMock = vi.fn().mockImplementation(async ({ data }: { data: { referredByUserId?: string } }) => ({
      id: 'u-new',
      email: 'invited@example.com',
      role: 'MEMBER',
      referredByUserId: data.referredByUserId ?? null,
      profile: { id: 'p-new', displayName: 'Invited Builder' },
    }));

    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      profile: {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce({ userId: 'u-referrer-1' })
          .mockResolvedValueOnce(null),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          user: { create: createMock },
        }),
      ),
      session: {
        create: vi.fn().mockResolvedValue({ id: 's-1' }),
      },
    } as unknown as PrismaService;

    const service = new AuthService(prisma);

    await service.register({
      email: 'invited@example.com',
      password: 'Str0ngPassw0rd!',
      displayName: 'Invited Builder',
      ref: '@Founder_Hero',
    });
    expect(createMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        data: expect.objectContaining({ referredByUserId: 'u-referrer-1' }),
      }),
    );

    await service.register({
      email: 'invited2@example.com',
      password: 'Str0ngPassw0rd!',
      displayName: 'Invited Two',
      ref: 'nobody_here',
    });
    expect(createMock.mock.calls[1]?.[0]?.data?.referredByUserId).toBeUndefined();
  });

  it('FDK-AUTH-002: blocks case-insensitive duplicate emails with 409 EMAIL_ALREADY_EXISTS (including P2002 race)', async () => {
    const findFirst = vi
      .fn()
      .mockResolvedValueOnce({ id: 'u-existing', email: 'user@test.com', deletedAt: null })
      .mockResolvedValueOnce(null);

    const p2002Error = Object.assign(new Error('Unique constraint failed on the fields: (`email`)'), {
      code: 'P2002',
      meta: { target: ['email'] },
    });

    const prisma = {
      user: { findFirst },
      $transaction: vi.fn().mockRejectedValueOnce(p2002Error),
    } as unknown as PrismaService;

    const service = new AuthService(prisma);

    await expect(
      service.register({
        email: '  User@Test.com ',
        password: 'Str0ngPassw0rd!',
        displayName: 'Duplicate User',
      }),
    ).rejects.toMatchObject({
      status: 409,
      response: expect.objectContaining({
        code: 'EMAIL_ALREADY_EXISTS',
      }),
    });

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          email: { equals: 'user@test.com', mode: 'insensitive' },
          deletedAt: null,
        }),
      }),
    );

    // Concurrent race hitting Postgres P2002 unique constraint also maps to 409 EMAIL_ALREADY_EXISTS
    await expect(
      service.register({
        email: 'Race@Test.com',
        password: 'Str0ngPassw0rd!',
        displayName: 'Race User',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('FDK-AUTH-002: normalizes mixed-case whitespace login emails, returns hasProfile, and uses fast OWASP Argon2id', async () => {
    const service = new AuthService({} as PrismaService);
    const fastHash = await service.hashPassword('Str0ngPassw0rd!');
    expect(fastHash).toContain('$argon2id$');
    expect(fastHash).toContain('m=19456,t=2,p=1');

    const findFirst = vi
      .fn()
      .mockResolvedValueOnce({
        id: 'u-with-profile',
        email: 'user@test.com',
        passwordHash: fastHash,
        role: 'MEMBER',
        isActive: true,
        deletedAt: null,
        profile: { username: 'user_hero', displayName: 'User Hero' },
      })
      .mockResolvedValueOnce({
        id: 'u-no-profile',
        email: 'newbie@test.com',
        passwordHash: fastHash,
        role: 'MEMBER',
        isActive: true,
        deletedAt: null,
        profile: null,
      });

    const prisma = {
      user: { findFirst, update: vi.fn() },
      session: {
        create: vi.fn().mockResolvedValue({ id: 'sess-fast' }),
      },
    } as unknown as PrismaService;

    const authed = new AuthService(prisma);
    const t0 = performance.now();
    const res1 = await authed.login({
      email: '  User@Test.com  ',
      password: 'Str0ngPassw0rd!',
    });
    const elapsedMs = performance.now() - t0;

    expect(findFirst).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: expect.objectContaining({
          email: { equals: 'user@test.com', mode: 'insensitive' },
          deletedAt: null,
        }),
        include: {
          profile: {
            select: {
              username: true,
              displayName: true,
            },
          },
        },
      }),
    );
    expect(res1.hasProfile).toBe(true);
    expect(res1.user.email).toBe('user@test.com');
    expect(elapsedMs).toBeLessThan(1000);

    const res2 = await authed.login({
      email: 'NEWBIE@TEST.COM',
      password: 'Str0ngPassw0rd!',
    });
    expect(res2.hasProfile).toBe(false);
  });

  it('FDK-OAUTH-001: rejects password login for OAuth-only user (OAUTH_ONLY_ACCOUNT) and completes register -> login round-trip', async () => {
    const storedUsers: Array<{
      id: string;
      email: string;
      passwordHash: string | null;
      role: string;
      isActive: boolean;
      deletedAt: Date | null;
      profile: { id: string; username: string | null; displayName: string } | null;
    }> = [
      {
        id: 'u-oauth-only',
        email: 'oauth@example.com',
        passwordHash: null,
        role: 'MEMBER',
        isActive: true,
        deletedAt: null,
        profile: { id: 'prof-oauth', username: null, displayName: 'OAuth Builder' },
      },
    ];

    const prisma = {
      user: {
        findFirst: vi.fn(async ({ where }: { where: { email: { equals: string } } }) => {
          const target = where.email.equals.toLowerCase();
          return storedUsers.find((u) => u.email.toLowerCase() === target && u.deletedAt === null) ?? null;
        }),
        update: vi.fn(),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          user: {
            create: vi.fn(async ({ data }: { data: { email: string; passwordHash: string; role: string } }) => {
              const created = {
                id: 'u-roundtrip',
                email: data.email,
                passwordHash: data.passwordHash,
                role: data.role,
                isActive: true,
                deletedAt: null,
                profile: { id: 'prof-roundtrip', username: null, displayName: 'Roundtrip Builder' },
              };
              storedUsers.push(created);
              return created;
            }),
          },
        }),
      ),
      session: {
        create: vi.fn().mockResolvedValue({ id: 'sess-rt' }),
      },
    } as unknown as PrismaService;

    const service = new AuthService(prisma);

    await expect(
      service.login({ email: 'oauth@example.com', password: 'AnyPassword123!' }),
    ).rejects.toMatchObject({
      status: 401,
      response: expect.objectContaining({
        code: 'OAUTH_ONLY_ACCOUNT',
      }),
    });

    await service.register({
      email: 'RoundTrip@Example.com',
      password: 'Str0ngPassw0rd!',
      displayName: 'Roundtrip Builder',
    });

    const loginRes = await service.login({
      email: '  roundtrip@example.com ',
      password: 'Str0ngPassw0rd!',
    });
    expect(loginRes.user.email).toBe('roundtrip@example.com');
    expect(loginRes.hasProfile).toBe(true);
    expect(loginRes.token).toBeTruthy();
  });

  it('SEC-07 & SEC-08: enforces 10-attempt failed login cooldown (429) without account enumeration and blocks reserved usernames', async () => {
    const prisma = {
      user: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
      session: {
        create: vi.fn(),
      },
    } as unknown as PrismaService;

    const service = new AuthService(prisma);

    for (let i = 0; i < 10; i += 1) {
      await expect(
        service.login({ email: 'BruteTarget@Example.com', password: 'WrongPassword1!' }),
      ).rejects.toMatchObject({
        status: 401,
        response: expect.objectContaining({ message: 'Invalid email or password.' }),
      });
    }

    await expect(
      service.login({ email: 'brutetarget@example.com', password: 'WrongPassword1!' }),
    ).rejects.toSatisfy((err: unknown) => err instanceof HttpException && err.getStatus() === 429);

    expect(updateProfileSchema.safeParse({ username: 'admin' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ username: 'Moderation' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ username: 'foundersdock' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ username: 'founder_one' }).success).toBe(true);
  });

  it('SEC-09 & SEC-10: exports sanitized DPDP data, supports OAuth confirmEmail deletion, and records AuditLog events', async () => {
    const auditLogs: Array<{ action: string; targetType: string; targetId: string }> = [];
    const userState = {
      id: 'u-oauth-del',
      email: 'oauth.builder@example.com',
      passwordHash: null as string | null,
      role: 'MEMBER',
      creditBalance: 4,
      emailDigestOptIn: true,
      isActive: true,
      deletedAt: null as Date | null,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      profile: { username: 'oauth_builder', displayName: 'OAuth Builder' },
    };

    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue(userState),
      },
      profile: {
        findUnique: vi.fn().mockResolvedValue({ username: 'oauth_builder', displayName: 'OAuth Builder' }),
      },
      oAuthAccount: {
        findMany: vi.fn().mockResolvedValue([
          { provider: 'github', providerUsername: 'octo', createdAt: new Date() },
        ]),
      },
      projectMember: { findMany: vi.fn().mockResolvedValue([]) },
      testCampaign: { findMany: vi.fn().mockResolvedValue([]) },
      testSubmission: { findMany: vi.fn().mockResolvedValue([]) },
      cohort: { findMany: vi.fn().mockResolvedValue([]) },
      cohortProject: { findMany: vi.fn().mockResolvedValue([]) },
      creditLedger: { findMany: vi.fn().mockResolvedValue([]) },
      auditLog: {
        create: vi.fn(async ({ data }: { data: { action: string; targetType: string; targetId: string } }) => {
          auditLogs.push(data);
          return data;
        }),
      },
      session: {
        deleteMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          session: { deleteMany: vi.fn() },
          oAuthAccount: { deleteMany: vi.fn() },
          passwordResetToken: { deleteMany: vi.fn() },
          notification: { deleteMany: vi.fn() },
          connectionRequest: { deleteMany: vi.fn() },
          user: {
            update: vi.fn(async ({ data }: { data: { isActive: boolean; deletedAt: Date } }) => {
              userState.isActive = data.isActive;
              userState.deletedAt = data.deletedAt;
            }),
          },
          profile: { updateMany: vi.fn() },
          auditLog: {
            create: vi.fn(async ({ data }: { data: { action: string; targetType: string; targetId: string } }) => {
              auditLogs.push(data);
              return data;
            }),
          },
        }),
      ),
    } as unknown as PrismaService;

    const service = new AuthService(prisma);

    const exported = await service.exportAccountData(userState.id);
    const serialized = JSON.stringify(exported);
    expect(exported.user.email).toBe('oauth.builder@example.com');
    expect(exported.linkedProviders).toHaveLength(1);
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('accessTokenEnc');
    expect(serialized).not.toContain('tokenHash');

    await service.revokeOtherSessions(userState.id, 'sess-1');
    expect(auditLogs).toContainEqual(
      expect.objectContaining({ action: 'SESSIONS_REVOKED', targetType: 'USER', targetId: userState.id }),
    );

    const parsedOAuthDel = deleteAccountSchema.safeParse({
      confirmEmail: 'oauth.builder@example.com',
      confirmation: 'DELETE',
    });
    expect(parsedOAuthDel.success).toBe(true);

    await expect(
      service.deleteAccount(userState.id, {
        confirmEmail: 'wrong@example.com',
        confirmation: 'DELETE',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    const deleted = await service.deleteAccount(userState.id, {
      confirmEmail: 'OAuth.Builder@Example.com',
      confirmation: 'DELETE',
    });
    expect(deleted.ok).toBe(true);
    expect(auditLogs).toContainEqual(
      expect.objectContaining({ action: 'ACCOUNT_DELETED', targetType: 'USER', targetId: userState.id }),
    );
  });
});
