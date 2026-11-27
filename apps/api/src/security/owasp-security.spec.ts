import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { IoAdapter } from '@nestjs/platform-socket.io';
import helmet from 'helmet';
import { io as ioClient } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../app.module';
import { AuthService } from '../auth/auth.service';
import { ApiExceptionFilter } from '../common/filters/api-exception.filter';
import { PrismaService } from '../prisma/prisma.service';

const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const USER_C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ADMIN_U = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const IDEA_B = '11111111-1111-4111-8111-111111111111';
const CONV_BC = '22222222-2222-4222-8222-222222222222';
const PROJ_B = '33333333-3333-4333-8333-333333333333';
const OPP_B = '44444444-4444-4444-8444-444444444444';
const APP_1 = '55555555-5555-4555-8555-555555555555';
const ORG_B = '66666666-6666-4666-8666-666666666666';

describe('OWASP ASVS & API Security Top 10 Regression Suite', () => {
  let app: INestApplication;
  let baseUrl: string;
  let csrfToken = '';
  let csrfCookie = '';

  beforeAll(async () => {
    const expressApp = await NestFactory.create<NestExpressApplication>(AppModule, {
      logger: false,
    });
    app = expressApp;
    app.useWebSocketAdapter(new IoAdapter(app));
    app.use(helmet({ contentSecurityPolicy: false }));
    expressApp.useBodyParser('json', { limit: '8kb' });
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new ApiExceptionFilter());

    const auth = app.get(AuthService);
    auth.authenticateToken = vi.fn(async (token: string | undefined) => {
      if (token === 'tok-a') return { id: USER_A, email: 'a@test.local', role: 'MEMBER', sessionId: 'sa' };
      if (token === 'tok-b') return { id: USER_B, email: 'b@test.local', role: 'MEMBER', sessionId: 'sb' };
      if (token === 'tok-admin') return { id: ADMIN_U, email: 'admin@test.local', role: 'ADMIN', sessionId: 'sadm' };
      // Forged, expired, idle-expired, and revoked tokens all return null
      return null;
    });

    const prisma = app.get(PrismaService);
    Object.assign(prisma, {
      $connect: vi.fn().mockResolvedValue(undefined),
      $disconnect: vi.fn().mockResolvedValue(undefined),
      $transaction: vi.fn(async (cb: (tx: any) => Promise<unknown>) => cb(prisma)),
      user: {
        findUnique: vi.fn(async ({ where }: any) => {
          if (where.id === USER_B) return { id: USER_B, isActive: true, email: 'b@test.local' };
          return null;
        }),
      },
      profile: {
        findFirst: vi.fn(async () => ({
          id: 'prof-b',
          userId: USER_B,
          username: 'user_b',
          displayName: 'User B',
          visibility: 'PRIVATE',
          user: { id: USER_B, role: 'MEMBER' },
        })),
      },
      idea: {
        findUnique: vi.fn(async () => ({ id: IDEA_B, authorId: USER_B, status: 'PUBLISHED' })),
      },
      conversation: {
        findUnique: vi.fn(async () => ({ id: CONV_BC })),
      },
      conversationMember: {
        findUnique: vi.fn(async ({ where }: any) => {
          const uid = where.conversationId_userId.userId;
          return uid === USER_B || uid === USER_C ? { id: 'cm-1' } : null;
        }),
      },
      project: {
        findUnique: vi.fn(async () => ({
          id: PROJ_B,
          ownerId: USER_B,
          isPrivate: true,
          members: [{ userId: USER_B, role: 'OWNER' }],
          tasks: [],
          milestones: [],
        })),
      },
      projectMember: {
        findUnique: vi.fn(async ({ where }: any) =>
          where.projectId_userId.userId === USER_B ? { id: 'pm-1', role: 'OWNER' } : null,
        ),
      },
      opportunity: {
        findUnique: vi.fn(async () => ({ id: OPP_B, posterId: USER_B, status: 'OPEN', applications: [] })),
      },
      opportunityApplication: {
        findUnique: vi.fn(async () => ({
          id: APP_1,
          opportunityId: OPP_B,
          applicantId: USER_C,
          opportunity: { posterId: USER_B },
        })),
        create: vi.fn(async () => {
          const err = new Error('Unique violation') as Error & { code: string };
          err.code = 'P2002';
          throw err;
        }),
      },
      organization: {
        findUnique: vi.fn(async () => ({ id: ORG_B, ownerId: USER_B })),
      },
      organizationMember: {
        findUnique: vi.fn(async ({ where }: any) =>
          where.organizationId_userId.userId === USER_B ? { id: 'om-1', role: 'OWNER' } : null,
        ),
      },
      connectionRequest: {
        findFirst: vi.fn(async () => null),
        findUnique: vi.fn(async () => null),
        create: vi.fn(async () => {
          const err = new Error('Unique violation') as Error & { code: string };
          err.code = 'P2002';
          throw err;
        }),
      },
    });

    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();

    const csrfRes = await fetch(`${baseUrl}/api/v1/auth/csrf`);
    const csrfJson = (await csrfRes.json()) as { csrfToken: string };
    csrfToken = csrfJson.csrfToken;
    const rawCookie = csrfRes.headers.getSetCookie?.().find((c) => c.startsWith('innovanta_csrf='));
    csrfCookie = rawCookie ? (rawCookie.split(';')[0] ?? '') : `innovanta_csrf=${csrfToken}`;
  });

  afterAll(async () => {
    await app.close();
  });

  function headersFor(token?: string, withCsrf = true, extra: Record<string, string> = {}) {
    const h: Record<string, string> = { 'content-type': 'application/json', ...extra };
    const cookies = [withCsrf ? csrfCookie : '', token ? `innovanta_session=${token}` : '']
      .filter(Boolean)
      .join('; ');
    if (cookies) h['cookie'] = cookies;
    if (withCsrf) h['x-csrf-token'] = csrfToken;
    return h;
  }

  it('1-5: blocks IDOR across PRIVATE profiles, ideas, conversations, projects, and opportunities', async () => {
    const profRes = await fetch(`${baseUrl}/api/v1/profiles/${USER_B}`, { headers: headersFor('tok-a', false) });
    expect(profRes.status).toBe(403);

    const ideaRes = await fetch(`${baseUrl}/api/v1/ideas/${IDEA_B}`, {
      method: 'PATCH',
      headers: headersFor('tok-a'),
      body: JSON.stringify({ title: 'Hijacked' }),
    });
    expect(ideaRes.status).toBe(403);

    const convRead = await fetch(`${baseUrl}/api/v1/conversations/${CONV_BC}/messages`, {
      headers: headersFor('tok-a', false),
    });
    expect(convRead.status).toBe(403);

    const convSend = await fetch(`${baseUrl}/api/v1/conversations/${CONV_BC}/messages`, {
      method: 'POST',
      headers: headersFor('tok-a'),
      body: JSON.stringify({ body: 'Intrusion' }),
    });
    expect(convSend.status).toBe(403);

    const projView = await fetch(`${baseUrl}/api/v1/projects/${PROJ_B}`, {
      headers: headersFor('tok-a', false),
    });
    expect(projView.status).toBe(403);

    const projTask = await fetch(`${baseUrl}/api/v1/projects/${PROJ_B}/tasks`, {
      method: 'POST',
      headers: headersFor('tok-a'),
      body: JSON.stringify({ title: 'Unauthorized task' }),
    });
    expect(projTask.status).toBe(403);

    const oppPatch = await fetch(`${baseUrl}/api/v1/opportunities/${OPP_B}/applications/${APP_1}`, {
      method: 'PATCH',
      headers: headersFor('tok-a'),
      body: JSON.stringify({ status: 'ACCEPTED' }),
    });
    expect(oppPatch.status).toBe(403);
  });

  it('6-8: enforces ADMIN-only telemetry/moderation, org isolation, and WebSocket room/origin controls', async () => {
    const modRes = await fetch(`${baseUrl}/api/v1/moderation/reports`, {
      headers: headersFor('tok-a', false),
    });
    expect(modRes.status).toBe(403);

    const metricsMember = await fetch(`${baseUrl}/api/v1/health/metrics`, {
      headers: headersFor('tok-a', false),
    });
    expect(metricsMember.status).toBe(403);

    const metricsAdmin = await fetch(`${baseUrl}/api/v1/health/metrics`, {
      headers: headersFor('tok-admin', false),
    });
    expect(metricsAdmin.status).toBe(200);

    const orgAdd = await fetch(`${baseUrl}/api/v1/organizations/${ORG_B}/members`, {
      method: 'POST',
      headers: headersFor('tok-a'),
      body: JSON.stringify({ userId: USER_C, role: 'MEMBER' }),
    });
    expect(orgAdd.status).toBe(403);

    // WebSocket: cross-origin rejected & unauthorized room join blocked
    const evilOriginSock = ioClient(`${baseUrl}/realtime`, {
      transports: ['websocket'],
      reconnection: false,
      extraHeaders: { origin: 'https://evil.example', cookie: 'innovanta_session=tok-a' },
    });
    const evilClosed = await new Promise<boolean>((resolve) => {
      evilOriginSock.on('disconnect', () => resolve(true));
      evilOriginSock.on('connect_error', () => resolve(true));
      setTimeout(() => resolve(!evilOriginSock.connected), 400);
    });
    expect(evilClosed).toBe(true);
    evilOriginSock.close();

    const sockA = ioClient(`${baseUrl}/realtime`, {
      transports: ['websocket'],
      reconnection: false,
      extraHeaders: { origin: 'http://localhost:3000', cookie: 'innovanta_session=tok-a' },
    });
    await new Promise<void>((resolve) => sockA.on('connect', () => resolve()));
    const joinRes = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      sockA.emit('conversation:join', { conversationId: CONV_BC }, (res: { ok: boolean; error?: string }) =>
        resolve(res),
      );
    });
    expect(joinRes.ok).toBe(false);
    expect(joinRes.error).toBe('FORBIDDEN');
    sockA.close();
  });

  it('9-14: rejects invalid sessions, CSRF/Origin mismatches, dangerous URLs, oversized payloads, duplicates, and brute force', async () => {
    for (const badTok of ['forged', 'expired', 'idle-expired', 'revoked']) {
      const r = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { cookie: `innovanta_session=${badTok}` },
      });
      expect(r.status).toBe(401);
    }

    const noCsrf = await fetch(`${baseUrl}/api/v1/ideas`, {
      method: 'POST',
      headers: headersFor('tok-a', false),
      body: JSON.stringify({ title: 'No CSRF', summary: 'Should be blocked by CsrfGuard.' }),
    });
    expect(noCsrf.status).toBe(403);

    const badOrigin = await fetch(`${baseUrl}/api/v1/ideas`, {
      method: 'POST',
      headers: headersFor('tok-a', true, { origin: 'https://attacker.example' }),
      body: JSON.stringify({ title: 'Bad Origin', summary: 'Should be blocked by CsrfGuard.' }),
    });
    expect(badOrigin.status).toBe(403);

    for (const badUrl of ['javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:msgbox(1)']) {
      const xssRes = await fetch(`${baseUrl}/api/v1/profiles/me`, {
        method: 'PATCH',
        headers: headersFor('tok-a'),
        body: JSON.stringify({ avatarUrl: badUrl }),
      });
      expect(xssRes.status).toBe(400);
    }

    const badUuid = await fetch(`${baseUrl}/api/v1/ideas/not-a-uuid`, {
      headers: headersFor('tok-a', false),
    });
    expect(badUuid.status).toBe(400);

    const oversized = await fetch(`${baseUrl}/api/v1/ideas`, {
      method: 'POST',
      headers: headersFor('tok-a'),
      body: JSON.stringify({ title: 'Big', summary: 'A'.repeat(16 * 1024) }),
    });
    expect(oversized.status).toBe(413);

    const dupConn = await fetch(`${baseUrl}/api/v1/connections`, {
      method: 'POST',
      headers: headersFor('tok-a'),
      body: JSON.stringify({ recipientId: USER_B }),
    });
    expect(dupConn.status).toBe(409);

    const dupApp = await fetch(`${baseUrl}/api/v1/opportunities/${OPP_B}/applications`, {
      method: 'POST',
      headers: headersFor('tok-a'),
      body: JSON.stringify({ coverNote: 'Duplicate' }),
    });
    expect(dupApp.status).toBe(409);

    // Brute-force login rate limit (10/60s on POST /auth/login)
    let saw429 = false;
    for (let i = 0; i < 12; i++) {
      const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: headersFor(undefined, true),
        body: JSON.stringify({ email: 'victim@test.local', password: 'wrong' }),
      });
      if (loginRes.status === 429) {
        saw429 = true;
        break;
      }
    }
    expect(saw429).toBe(true);
  });
});
