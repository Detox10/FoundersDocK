import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../app.module';
import { AuthService } from '../auth/auth.service';
import { ApiExceptionFilter } from '../common/filters/api-exception.filter';
import { PrismaService } from '../prisma/prisma.service';

describe('HTTP Security, Headers, CSRF, Rate Limiting & IDOR Integration', () => {
  let app: INestApplication;
  let baseUrl: string;
  let mockAuth: { authenticateToken: ReturnType<typeof vi.fn> };
  let mockPrisma: {
    $transaction: ReturnType<typeof vi.fn>;
    user: { findUnique: ReturnType<typeof vi.fn> };
    idea: { findUnique: ReturnType<typeof vi.fn> };
    connectionRequest: { findUnique: ReturnType<typeof vi.fn> };
    mentorshipSession: { findUnique: ReturnType<typeof vi.fn> };
  };

  beforeAll(async () => {
    mockAuth = {
      authenticateToken: vi.fn().mockResolvedValue(null),
    };
    mockPrisma = {
      $transaction: vi.fn((cb: (tx: unknown) => Promise<unknown>) => cb(mockPrisma)),
      user: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      idea: {
        findUnique: vi.fn().mockResolvedValue({
          id: '11111111-1111-4111-8111-111111111111',
          authorId: 'owner-user',
        }),
      },
      connectionRequest: {
        findUnique: vi.fn().mockResolvedValue({
          id: '22222222-2222-4222-8222-222222222222',
          requesterId: 'user-a',
          recipientId: 'user-b',
          status: 'PENDING',
        }),
      },
      mentorshipSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: '33333333-3333-4333-8333-333333333333',
          mentorId: 'mentor-1',
          menteeId: 'user-a',
          topic: 'Architecture',
          status: 'REQUESTED',
        }),
      },
    };

    app = await NestFactory.create(AppModule, { logger: false });
    app.use(helmet({ contentSecurityPolicy: false }));
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new ApiExceptionFilter());

    const prismaInstance = app.get(PrismaService);
    prismaInstance.$connect = vi.fn().mockResolvedValue(undefined);
    prismaInstance.$disconnect = vi.fn().mockResolvedValue(undefined);
    Object.assign(prismaInstance, mockPrisma);

    const authInstance = app.get(AuthService);
    authInstance.authenticateToken = mockAuth.authenticateToken;

    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  it('includes Helmet security headers and X-Request-Id correlation header', async () => {
    const live = await fetch(`${baseUrl}/api/v1/health/live`);
    expect(live.status).toBe(200);
    expect(live.headers.get('x-request-id')).toBeTruthy();
    expect(live.headers.get('x-content-type-options')).toBe('nosniff');
    expect(live.headers.get('x-frame-options')).toBe('SAMEORIGIN');
  });

  it('rejects unauthenticated and forged-cookie requests with 401 ApiErrorEnvelope', async () => {
    const res1 = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { 'x-request-id': 'corr-401-test' },
    });
    expect(res1.status).toBe(401);
    expect(res1.headers.get('x-request-id')).toBe('corr-401-test');
    const body1 = (await res1.json()) as { error: { code: string; requestId: string } };
    expect(body1.error.code).toBe('UNAUTHORIZED');
    expect(body1.error.requestId).toBe('corr-401-test');

    const res2 = await fetch(`${baseUrl}/api/v1/connections`, {
      headers: { cookie: 'innovanta_session=forged-opaque-token' },
    });
    expect(res2.status).toBe(401);
  });

  it('enforces CSRF token & Origin validation on cookie-authenticated mutations (403)', async () => {
    const csrfRes = await fetch(`${baseUrl}/api/v1/auth/csrf`);
    expect(csrfRes.status).toBe(200);
    const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
    expect(csrfToken.length).toBeGreaterThanOrEqual(32);

    // Missing CSRF header with session cookie -> 403
    const missingCsrf = await fetch(
      `${baseUrl}/api/v1/ideas/11111111-1111-4111-8111-111111111111`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          cookie: `innovanta_session=valid-token; innovanta_csrf=${csrfToken}`,
        },
        body: JSON.stringify({ title: 'No CSRF header' }),
      },
    );
    expect(missingCsrf.status).toBe(403);

    // Mismatched Origin -> 403
    const badOrigin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        origin: 'https://evil.example.com',
      },
      body: JSON.stringify({ email: 'a@example.com', password: 'password123' }),
    });
    expect(badOrigin.status).toBe(403);
  });

  it('returns 400 VALIDATION_ERROR on invalid payloads and invalid UUID params', async () => {
    const badReg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', password: '123', displayName: 'A' }),
    });
    expect(badReg.status).toBe(400);
    const regBody = (await badReg.json()) as {
      error: { code: string; details: Array<{ field?: string; message: string }> };
    };
    expect(regBody.error.code).toBe('VALIDATION_ERROR');
    expect(regBody.error.details.length).toBeGreaterThanOrEqual(1);

    const badUuid = await fetch(`${baseUrl}/api/v1/ideas/not-a-uuid`);
    expect(badUuid.status).toBe(400);
  });

  it('enforces cross-user IDOR and ADMIN/MODERATOR RBAC over HTTP', async () => {
    mockAuth.authenticateToken.mockResolvedValue({
      id: 'user-a',
      email: 'a@example.com',
      role: 'MEMBER',
    });

    const csrfRes = await fetch(`${baseUrl}/api/v1/auth/csrf`);
    const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
    const authHeaders = {
      'Content-Type': 'application/json',
      cookie: `innovanta_session=valid-token; innovanta_csrf=${csrfToken}`,
      'x-csrf-token': csrfToken,
    };

    const ideaPatch = await fetch(
      `${baseUrl}/api/v1/ideas/11111111-1111-4111-8111-111111111111`,
      {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ title: 'Attempted overwrite' }),
      },
    );
    expect(ideaPatch.status).toBe(403);

    const connAccept = await fetch(
      `${baseUrl}/api/v1/connections/22222222-2222-4222-8222-222222222222/accept`,
      {
        method: 'POST',
        headers: authHeaders,
      },
    );
    expect(connAccept.status).toBe(403);

    const modQueue = await fetch(`${baseUrl}/api/v1/moderation/reports`, {
      headers: { cookie: `innovanta_session=valid-token` },
    });
    expect(modQueue.status).toBe(403);

    const mentorAccept = await fetch(
      `${baseUrl}/api/v1/mentorships/33333333-3333-4333-8333-333333333333/accept`,
      {
        method: 'POST',
        headers: authHeaders,
      },
    );
    expect(mentorAccept.status).toBe(403);
  });

  it('enforces rate limiting (429 Too Many Requests) on password-reset/request', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await fetch(`${baseUrl}/api/v1/auth/password-reset/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ratelimit@example.com' }),
      });
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 5).every((s) => s === 200)).toBe(true);
    expect(statuses[5]).toBe(429);
  });

  it('SEC-12: numeric trust proxy ignores forged leftmost X-Forwarded-For spoofing on throttled routes', async () => {
    const proxiedApp = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false });
    proxiedApp.set('trust proxy', 1);
    proxiedApp.setGlobalPrefix('api/v1');
    const prismaInst = proxiedApp.get(PrismaService);
    prismaInst.$connect = vi.fn().mockResolvedValue(undefined);
    prismaInst.$disconnect = vi.fn().mockResolvedValue(undefined);
    prismaInst.user.findUnique = vi.fn().mockResolvedValue(null);
    prismaInst.user.findFirst = vi.fn().mockResolvedValue(null);
    await proxiedApp.listen(0, '127.0.0.1');

    try {
      const proxiedUrl = await proxiedApp.getUrl();
      const statuses: number[] = [];
      for (let i = 0; i < 6; i += 1) {
        const res = await fetch(`${proxiedUrl}/api/v1/auth/forgot-password`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-for': `1.2.3.${i + 1}, 198.51.100.77`,
          },
          body: JSON.stringify({ email: `spoof${i}@example.com` }),
        });
        statuses.push(res.status);
      }
      expect(statuses.slice(0, 5).every((s) => s === 200)).toBe(true);
      expect(statuses[5]).toBe(429);
    } finally {
      await proxiedApp.close();
    }
  });
});
