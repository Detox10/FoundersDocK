import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { io as ioClient, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../app.module';
import { AuthService } from '../auth/auth.service';
import { REALTIME_TICKET_TTL_MS, RealtimeTicketService } from '../auth/realtime-ticket.service';
import { MessagingService } from '../messaging/messaging.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxService } from './outbox.service';
import { RealtimeGateway } from './realtime.gateway';

const CONV_ID = '11111111-1111-4111-8111-111111111111';
const USER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const USER_C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const SESSION_A = '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SESSION_REVOKED = '22222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function connectSocket(
  url: string,
  cookie?: string,
  opts: {
    auth?: Record<string, unknown>;
    query?: Record<string, string>;
    origin?: string;
  } = {},
): Promise<Socket> {
  return new Promise((resolve) => {
    const extraHeaders: Record<string, string> = {};
    if (cookie) extraHeaders.cookie = cookie;
    if (opts.origin) extraHeaders.origin = opts.origin;
    const socket = ioClient(`${url}/realtime`, {
      transports: ['websocket'],
      reconnection: false,
      extraHeaders,
      ...(opts.auth ? { auth: opts.auth } : {}),
      ...(opts.query ? { query: opts.query } : {}),
    });
    const timer = setTimeout(() => resolve(socket), 500);
    socket.on('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.on('connect_error', () => {
      clearTimeout(timer);
      resolve(socket);
    });
  });
}

function waitForDisconnect(socket: Socket): Promise<boolean> {
  return new Promise((resolve) => {
    if (!socket.connected) {
      socket.once('connect', () => {
        socket.once('disconnect', () => resolve(true));
        setTimeout(() => resolve(!socket.connected), 350);
      });
      socket.once('connect_error', () => resolve(true));
      socket.once('disconnect', () => resolve(true));
      setTimeout(() => resolve(!socket.connected), 350);
      return;
    }
    socket.once('disconnect', () => resolve(true));
    setTimeout(() => resolve(!socket.connected), 350);
  });
}

describe('RealtimeGateway, Persistence-First Messaging & OutboxService', () => {
  let app: INestApplication;
  let baseUrl: string;

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false });
    app.useWebSocketAdapter(new IoAdapter(app));
    app.setGlobalPrefix('api/v1');

    const auth = app.get(AuthService);
    auth.authenticateToken = vi.fn(async (token: string | undefined): Promise<any> => {
      if (token === 'token-a') return { id: USER_A, email: 'a@test.local', role: 'MEMBER', sessionId: SESSION_A };
      if (token === 'token-b') return { id: USER_B, email: 'b@test.local', role: 'MEMBER', sessionId: 's-b' };
      if (token === 'token-c') return { id: USER_C, email: 'c@test.local', role: 'MEMBER', sessionId: 's-c' };
      if (token === 'token-revoked') {
        return { id: USER_A, email: 'a@test.local', role: 'MEMBER', sessionId: SESSION_REVOKED };
      }
      return null;
    });

    const futureExpiry = new Date(Date.now() + 60 * 60 * 1000);
    const activeSessionRow = {
      id: SESSION_A,
      userId: USER_A,
      revokedAt: null,
      expiresAt: futureExpiry,
      lastSeenAt: new Date(),
      user: {
        id: USER_A,
        email: 'a@test.local',
        role: 'MEMBER',
        isActive: true,
        deletedAt: null,
      },
    };
    const revokedSessionRow = {
      ...activeSessionRow,
      id: SESSION_REVOKED,
      revokedAt: new Date(),
    };

    const prisma = app.get(PrismaService);
    Object.assign(prisma, {
      $connect: vi.fn().mockResolvedValue(undefined),
      $disconnect: vi.fn().mockResolvedValue(undefined),
      session: {
        findUnique: vi.fn(async ({ where }: any) => {
          if (where.id === SESSION_A) return { ...activeSessionRow, lastSeenAt: new Date() };
          if (where.id === SESSION_REVOKED) return { ...revokedSessionRow, lastSeenAt: new Date() };
          return null;
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      conversation: {
        findUnique: vi.fn().mockResolvedValue({ id: CONV_ID }),
        update: vi.fn().mockResolvedValue({ id: CONV_ID }),
      },
      conversationMember: {
        findUnique: vi.fn(async ({ where }: any) => {
          const uid = where.conversationId_userId.userId;
          return uid === USER_A || uid === USER_B ? { id: `cm-${uid}` } : null;
        }),
        findMany: vi.fn().mockResolvedValue([{ userId: USER_B }]),
      },
      message: {
        create: vi.fn(async ({ data }: any) => ({
          id: '44444444-4444-4444-8444-444444444444',
          conversationId: data.conversationId,
          senderId: data.senderId,
          body: data.body,
          createdAt: new Date('2026-11-27T08:00:00Z'),
          sender: { id: data.senderId, profile: { displayName: 'Alice' } },
        })),
      },
      notification: {
        create: vi.fn(async ({ data }: any) => ({
          id: '55555555-5555-4555-8555-555555555555',
          userId: data.userId,
          type: data.type,
          title: data.title,
          body: data.body ?? null,
          createdAt: new Date('2026-11-27T08:00:00Z'),
        })),
      },
      outboxEvent: {
        create: vi.fn(async ({ data }: any) => ({
          id: '66666666-6666-4666-8666-666666666666',
          ...data,
          status: 'PENDING',
          attempts: 0,
        })),
      },
    });

    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated and forged cookies on Socket.IO handshake', async () => {
    const anon = ioClient(`${baseUrl}/realtime`, { transports: ['websocket'], reconnection: false });
    const anonClosed = await new Promise<boolean>((resolve) => {
      anon.on('disconnect', () => resolve(true));
      anon.on('connect_error', () => resolve(true));
      setTimeout(() => resolve(!anon.connected), 400);
    });
    expect(anonClosed).toBe(true);
    anon.close();

    const forged = ioClient(`${baseUrl}/realtime`, {
      transports: ['websocket'],
      reconnection: false,
      extraHeaders: { cookie: 'innovanta_session=forged-token' },
    });
    const forgedClosed = await new Promise<boolean>((resolve) => {
      forged.on('disconnect', () => resolve(true));
      forged.on('connect_error', () => resolve(true));
      setTimeout(() => resolve(!forged.connected), 400);
    });
    expect(forgedClosed).toBe(true);
    forged.close();
  });

  it('authenticates User A/B/C, blocks unauthorized User C room join, and delivers persistence-first events', async () => {
    const sockA = await connectSocket(baseUrl, 'innovanta_session=token-a');
    const sockB = await connectSocket(baseUrl, 'innovanta_session=token-b');
    const sockC = await connectSocket(baseUrl, 'innovanta_session=token-c');

    expect(sockA.connected).toBe(true);
    expect(sockB.connected).toBe(true);
    expect(sockC.connected).toBe(true);

    const joinB = await new Promise<{ ok: boolean }>((resolve) => {
      sockB.emit('conversation:join', { conversationId: CONV_ID }, (res: { ok: boolean }) => resolve(res));
    });
    expect(joinB.ok).toBe(true);

    const joinC = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      sockC.emit('conversation:join', { conversationId: CONV_ID }, (res: { ok: boolean; error?: string }) =>
        resolve(res),
      );
    });
    expect(joinC.ok).toBe(false);
    expect(joinC.error).toBe('FORBIDDEN');

    const bMsgPromise = new Promise<any>((resolve) => {
      sockB.once('message:new', (payload) => resolve(payload));
    });
    const bNotifPromise = new Promise<any>((resolve) => {
      sockB.once('notification:new', (payload) => resolve(payload));
    });
    let cReceived = false;
    sockC.once('message:new', () => {
      cReceived = true;
    });

    const messaging = app.get(MessagingService);
    const saved = await messaging.sendMessage(CONV_ID, USER_A, { body: 'Persisted first!' });
    expect(saved.body).toBe('Persisted first!');

    const [msgEvent, notifEvent] = await Promise.all([bMsgPromise, bNotifPromise]);
    expect(msgEvent.body).toBe('Persisted first!');
    expect(notifEvent.type).toBe('NEW_MESSAGE');
    expect(cReceived).toBe(false);

    sockA.close();
    sockB.close();
    sockC.close();
  });

  it('still persists DB records if realtime emission throws', async () => {
    const gateway = app.get(RealtimeGateway);
    const origServer = gateway.server;
    gateway.server = {
      to: () => ({
        emit: () => {
          throw new Error('Socket adapter offline');
        },
      }),
    } as any;

    const notifications = app.get(NotificationsService);
    await expect(
      notifications.createNotification(USER_A, 'CONNECTION_REQUEST', 'Test'),
    ).resolves.toMatchObject({ userId: USER_A, type: 'CONNECTION_REQUEST' });

    gateway.server = origServer;
  });

  it('enforces OutboxService idempotency, retry backoff, and DEAD_LETTER escalation', async () => {
    const rows = new Map<string, any>();
    const mockPrisma = {
      outboxEvent: {
        create: vi.fn(async ({ data }: any) => {
          for (const existing of rows.values()) {
            if (existing.idempotencyKey === data.idempotencyKey) {
              const err = new Error('Unique constraint') as Error & { code: string };
              err.code = 'P2002';
              throw err;
            }
          }
          const row = {
            id: '77777777-7777-4777-8777-777777777777',
            ...data,
            status: 'PENDING',
            attempts: 0,
            maxAttempts: data.maxAttempts ?? 2,
          };
          rows.set(row.id, row);
          return row;
        }),
        findUnique: vi.fn(async ({ where }: any) => {
          if (where.id) return rows.get(where.id) ?? null;
          for (const r of rows.values()) {
            if (r.idempotencyKey === where.idempotencyKey) return r;
          }
          return null;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const r = rows.get(where.id);
          Object.assign(r, data);
          return r;
        }),
      },
    } as unknown as PrismaService;

    const outbox = new OutboxService(mockPrisma);
    const first = await outbox.enqueue({
      aggregateType: 'Notification',
      aggregateId: '88888888-8888-4888-8888-888888888888',
      eventType: 'notification:new',
      idempotencyKey: 'notif:dedup-1',
      payload: { ok: true },
      maxAttempts: 2,
    });
    const dup = await outbox.enqueue({
      aggregateType: 'Notification',
      aggregateId: '88888888-8888-4888-8888-888888888888',
      eventType: 'notification:new',
      idempotencyKey: 'notif:dedup-1',
      payload: { ok: true },
      maxAttempts: 2,
    });
    expect(dup.id).toBe(first.id);

    const attempt1 = await outbox.processEvent(first.id, async () => {
      throw new Error('Transient network error');
    });
    expect(attempt1).toBe('RETRY_SCHEDULED');

    const attempt2 = await outbox.processEvent(first.id, async () => {
      throw new Error('Permanent failure');
    });
    expect(attempt2).toBe('DEAD_LETTER');

    const skipped = await outbox.processEvent(first.id, async () => undefined);
    expect(skipped).toBe('SKIPPED');
  });

  it('requires authenticated session on POST /api/v1/auth/realtime-token and enforces CSRF', async () => {
    const unauth = await fetch(`${baseUrl}/api/v1/auth/realtime-token`, { method: 'POST' });
    expect(unauth.status).toBe(401);

    const csrfRes = await fetch(`${baseUrl}/api/v1/auth/csrf`);
    const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };

    const missingCsrf = await fetch(`${baseUrl}/api/v1/auth/realtime-token`, {
      method: 'POST',
      headers: { cookie: `innovanta_session=token-a; innovanta_csrf=${csrfToken}` },
    });
    expect(missingCsrf.status).toBe(403);

    const issued = await fetch(`${baseUrl}/api/v1/auth/realtime-token`, {
      method: 'POST',
      headers: {
        cookie: `innovanta_session=token-a; innovanta_csrf=${csrfToken}`,
        'x-csrf-token': csrfToken,
      },
    });
    expect(issued.status).toBe(200);
    const body = (await issued.json()) as { token: string; expiresInSeconds: number };
    expect(body.expiresInSeconds).toBe(30);
    expect(typeof body.token).toBe('string');
    expect(body.token.length).toBe(64);
  });

  it('authenticates cross-origin Socket.IO via handshake.auth.token without cookies and blocks replay', async () => {
    const csrfRes = await fetch(`${baseUrl}/api/v1/auth/csrf`);
    const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
    const issued = await fetch(`${baseUrl}/api/v1/auth/realtime-token`, {
      method: 'POST',
      headers: {
        cookie: `innovanta_session=token-a; innovanta_csrf=${csrfToken}`,
        'x-csrf-token': csrfToken,
      },
    });
    const { token } = (await issued.json()) as { token: string };

    // Valid cross-origin ticket (no session cookie sent) -> connects and joins authorized room
    const sock = await connectSocket(baseUrl, undefined, { auth: { token } });
    expect(sock.connected).toBe(true);
    const joinRes = await new Promise<{ ok: boolean }>((resolve) => {
      sock.emit('conversation:join', { conversationId: CONV_ID }, (res: { ok: boolean }) => resolve(res));
    });
    expect(joinRes.ok).toBe(true);
    sock.close();

    // Replay with the same single-use ticket -> rejected & disconnected
    const replay = await connectSocket(baseUrl, undefined, { auth: { token } });
    expect(await waitForDisconnect(replay)).toBe(true);
    replay.close();
  });

  it('rejects expired tickets, revoked sessions, wrong origins, and query-string tickets', async () => {
    const ticketService = app.get(RealtimeTicketService);

    // 1. Expired ticket (>30s)
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const expiredIssued = await ticketService.issueRealtimeToken(USER_A, SESSION_A);
    nowSpy.mockReturnValue(1_000_000 + REALTIME_TICKET_TTL_MS + 1000);
    const expiredSock = await connectSocket(baseUrl, undefined, {
      auth: { token: expiredIssued.token },
    });
    expect(await waitForDisconnect(expiredSock)).toBe(true);
    expiredSock.close();
    nowSpy.mockRestore();

    // 2. Revoked session behind an otherwise fresh ticket
    const revokedIssued = await ticketService.issueRealtimeToken(USER_A, SESSION_REVOKED);
    const revokedSock = await connectSocket(baseUrl, undefined, {
      auth: { token: revokedIssued.token },
    });
    expect(await waitForDisconnect(revokedSock)).toBe(true);
    revokedSock.close();

    // 3. Mismatched Origin header even with a valid ticket
    const wrongOriginIssued = await ticketService.issueRealtimeToken(USER_A, SESSION_A);
    const wrongOriginSock = await connectSocket(baseUrl, undefined, {
      origin: 'https://evil.example',
      auth: { token: wrongOriginIssued.token },
    });
    expect(await waitForDisconnect(wrongOriginSock)).toBe(true);
    wrongOriginSock.close();

    // 4. Token passed in handshake.query.token instead of handshake.auth.token -> rejected
    const queryIssued = await ticketService.issueRealtimeToken(USER_A, SESSION_A);
    const querySock = await connectSocket(baseUrl, undefined, {
      query: { token: queryIssued.token },
    });
    expect(await waitForDisconnect(querySock)).toBe(true);
    querySock.close();
  });
});
