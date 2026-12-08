import { Inject, Injectable, OnModuleDestroy, Optional } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { createAdapter } from '@socket.io/redis-adapter';
import type {
  ClientToServerEvents,
  RealtimeMessageNewEvent,
  RealtimeMessageReadEvent,
  RealtimeNotificationEvent,
  ServerToClientEvents,
} from '@innovanta/api-contracts';
import Redis from 'ioredis';
import type { Server, Socket } from 'socket.io';
import {
  extractSessionCookie,
  parseCookieHeader,
  type AuthenticatedUser,
} from '../auth/auth.constants';
import { AuthService } from '../auth/auth.service';
import { RealtimeTicketService } from '../auth/realtime-ticket.service';
import { PrismaService } from '../prisma/prisma.service';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getAllowedWebOrigins(): string[] {
  const origins = (process.env.WEB_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (process.env.NODE_ENV !== 'production' && origins.includes('http://localhost:3000')) {
    origins.push('http://127.0.0.1:3000');
  }
  return origins;
}

function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  return getAllowedWebOrigins().includes(origin.trim().replace(/\/+$/, ''));
}

type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
type TypedServer = Server<ClientToServerEvents, ServerToClientEvents>;

@Injectable()
@WebSocketGateway({
  namespace: '/realtime',
  cors: {
    origin: (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) => {
      if (isOriginAllowed(origin)) {
        cb(null, true);
        return;
      }
      cb(new Error('ORIGIN_NOT_ALLOWED'), false);
    },
    credentials: true,
  },
})
export class RealtimeGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy
{
  @WebSocketServer()
  server?: TypedServer;

  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;

  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(RealtimeTicketService) private readonly realtimeTickets?: RealtimeTicketService,
  ) {}

  afterInit(server: TypedServer): void {
    const redisUrl = process.env.REDIS_URL?.trim();
    if (!redisUrl) return;

    try {
      this.pubClient = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 });
      this.subClient = this.pubClient.duplicate();
      this.pubClient.on('error', () => undefined);
      this.subClient.on('error', () => undefined);
      server.adapter(createAdapter(this.pubClient, this.subClient) as any);
    } catch {
      // Graceful fallback to single-instance Socket.IO adapter
    }
  }

  async handleConnection(client: TypedSocket): Promise<void> {
    const originHeader = client.handshake?.headers?.origin;
    if (typeof originHeader === 'string' && !isOriginAllowed(originHeader)) {
      client.disconnect(true);
      return;
    }

    const cookies = parseCookieHeader(client.handshake?.headers?.cookie);
    const token = extractSessionCookie(cookies);
    let user = await this.authService.authenticateToken(token);

    // Cross-origin fallback: accept ONLY single-use handshake.auth.token (never query strings).
    if (!user && this.realtimeTickets) {
      const authPayload = client.handshake?.auth as { token?: unknown } | undefined;
      const ticketToken =
        typeof authPayload?.token === 'string' ? authPayload.token.trim() : undefined;
      if (ticketToken) {
        const ticket = await this.realtimeTickets.consumeRealtimeToken(ticketToken);
        if (ticket) {
          user = await this.authService.authenticateSessionById(ticket.sessionId, ticket.userId);
        }
      }
    }

    if (!user) {
      client.disconnect(true);
      return;
    }

    (client.data as { user?: AuthenticatedUser }).user = user;
    await client.join(`user:${user.id}`);
  }

  handleDisconnect(_client: TypedSocket): void {
    // Socket.IO automatically cleans up room memberships on disconnect.
  }

  @SubscribeMessage('conversation:join')
  async handleConversationJoin(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() payload: { conversationId?: string },
  ): Promise<{ ok: boolean; error?: string }> {
    const user = (client.data as { user?: AuthenticatedUser }).user;
    if (!user) {
      client.disconnect(true);
      return { ok: false, error: 'UNAUTHORIZED' };
    }

    const conversationId = payload?.conversationId;
    if (!conversationId || !UUID_REGEX.test(conversationId)) {
      return { ok: false, error: 'INVALID_CONVERSATION_ID' };
    }

    const membership = await this.prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: { conversationId, userId: user.id },
      },
      select: { id: true },
    });

    if (!membership) {
      return { ok: false, error: 'FORBIDDEN' };
    }

    await client.join(`conversation:${conversationId}`);
    return { ok: true };
  }

  @SubscribeMessage('conversation:leave')
  async handleConversationLeave(
    @ConnectedSocket() client: TypedSocket,
    @MessageBody() payload: { conversationId?: string },
  ): Promise<{ ok: boolean }> {
    if (payload?.conversationId && UUID_REGEX.test(payload.conversationId)) {
      await client.leave(`conversation:${payload.conversationId}`);
    }
    return { ok: true };
  }

  emitNotification(userId: string, payload: RealtimeNotificationEvent): void {
    try {
      this.server?.to(`user:${userId}`).emit('notification:new', payload);
    } catch {
      // Non-fatal: notification is already persisted in PostgreSQL
    }
  }

  emitMessageNew(conversationId: string, payload: RealtimeMessageNewEvent): void {
    try {
      this.server?.to(`conversation:${conversationId}`).emit('message:new', payload);
    } catch {
      // Non-fatal: message is already persisted in PostgreSQL
    }
  }

  emitMessageRead(conversationId: string, payload: RealtimeMessageReadEvent): void {
    try {
      this.server?.to(`conversation:${conversationId}`).emit('message:read', payload);
    } catch {
      // Non-fatal: read receipt is already persisted in PostgreSQL
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pubClient?.quit().catch(() => this.pubClient?.disconnect());
    await this.subClient?.quit().catch(() => this.subClient?.disconnect());
  }
}
