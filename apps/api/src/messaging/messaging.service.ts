import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  CreateConversationInput,
  PaginationQuery,
  SendMessageInput,
} from '@innovanta/validators';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxService } from '../realtime/outbox.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

@Injectable()
export class MessagingService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
    @Optional() @Inject(OutboxService) private readonly outbox?: OutboxService,
    @Optional() @Inject(RealtimeGateway) private readonly realtime?: RealtimeGateway,
  ) {}

  async listConversations(userId: string, query: PaginationQuery = { page: 1, limit: 20 }) {
    const skip = query.cursor ? 1 : (query.page - 1) * query.limit;
    const conversations = await this.prisma.conversation.findMany({
      where: {
        members: { some: { userId } },
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      ...(query.cursor ? { cursor: { id: query.cursor } } : {}),
      skip,
      take: query.limit,
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
        members: {
          select: {
            userId: true,
            lastReadAt: true,
            user: {
              select: {
                id: true,
                profile: { select: { displayName: true, headline: true } },
              },
            },
          },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, body: true, senderId: true, createdAt: true },
        },
      },
    });

    const convIds = conversations.map((c) => c.id);
    const unreadRows =
      convIds.length > 0
        ? await this.prisma.message.findMany({
            where: {
              conversationId: { in: convIds },
              senderId: { not: userId },
            },
            select: { conversationId: true, createdAt: true },
          })
        : [];

    const lastReadByConv = new Map<string, Date | null>();
    for (const c of conversations) {
      const me = c.members.find((m) => m.userId === userId);
      lastReadByConv.set(c.id, me?.lastReadAt ?? null);
    }

    const unreadCounts = new Map<string, number>();
    for (const row of unreadRows) {
      const lastRead = lastReadByConv.get(row.conversationId);
      if (!lastRead || row.createdAt > lastRead) {
        unreadCounts.set(row.conversationId, (unreadCounts.get(row.conversationId) ?? 0) + 1);
      }
    }

    return conversations.map((c) => ({
      ...c,
      unreadCount: unreadCounts.get(c.id) ?? 0,
    }));
  }

  async createConversation(creatorId: string, input: CreateConversationInput) {
    const memberIds = Array.from(new Set([creatorId, ...input.participantIds]));
    if (memberIds.length < 2) {
      throw new BadRequestException({
        code: 'INVALID_PARTICIPANTS',
        message: 'A conversation requires at least two distinct participants.',
      });
    }

    const activeUsers = await this.prisma.user.findMany({
      where: { id: { in: memberIds }, isActive: true },
      select: { id: true },
    });
    if (activeUsers.length !== memberIds.length) {
      throw new NotFoundException({
        code: 'PARTICIPANT_NOT_FOUND',
        message: 'One or more participants do not exist or are inactive.',
      });
    }

    const otherIds = memberIds.filter((id) => id !== creatorId);
    if (otherIds.length > 0 && typeof this.prisma.connectionRequest?.findFirst === 'function') {
      const blocked = await this.prisma.connectionRequest.findFirst({
        where: {
          status: 'BLOCKED',
          OR: [
            { requesterId: creatorId, recipientId: { in: otherIds } },
            { recipientId: creatorId, requesterId: { in: otherIds } },
          ],
        },
        select: { id: true },
      });
      if (blocked) {
        throw new ForbiddenException({
          code: 'USER_BLOCKED',
          message: 'You cannot start a conversation with a blocked user.',
        });
      }
    }

    return this.prisma.conversation.create({
      data: {
        title: input.title,
        members: {
          create: memberIds.map((userId) => ({ userId })),
        },
      },
      include: {
        members: {
          select: {
            userId: true,
            user: { select: { id: true, profile: { select: { displayName: true } } } },
          },
        },
      },
    });
  }

  async listMessages(conversationId: string, userId: string, query: PaginationQuery) {
    await this.requireMembership(conversationId, userId);
    const skip = query.cursor ? 1 : (query.page - 1) * query.limit;

    const [rows, total] = await Promise.all([
      this.prisma.message.findMany({
        where: { conversationId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        ...(query.cursor ? { cursor: { id: query.cursor } } : {}),
        skip,
        take: query.limit + 1,
        select: {
          id: true,
          conversationId: true,
          senderId: true,
          body: true,
          createdAt: true,
          sender: {
            select: {
              id: true,
              profile: { select: { displayName: true } },
            },
          },
        },
      }),
      this.prisma.message.count({ where: { conversationId } }),
    ]);

    const hasMore = rows.length > query.limit;
    const items = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

    await this.markConversationRead(conversationId, userId);
    return { items, page: query.page, limit: query.limit, total, nextCursor };
  }

  async markConversationRead(conversationId: string, userId: string) {
    await this.requireMembership(conversationId, userId);
    const readAt = new Date();
    await this.prisma.conversationMember.updateMany({
      where: { conversationId, userId },
      data: { lastReadAt: readAt },
    });
    this.realtime?.emitMessageRead(conversationId, {
      conversationId,
      userId,
      readAt: readAt.toISOString(),
    });
    return { read: true, conversationId };
  }

  async sendMessage(conversationId: string, senderId: string, input: SendMessageInput) {
    await this.requireMembership(conversationId, senderId);

    const [message, otherMembers] = await Promise.all([
      this.prisma.message.create({
        data: {
          conversationId,
          senderId,
          body: input.body,
        },
        include: {
          sender: {
            select: {
              id: true,
              profile: { select: { displayName: true } },
            },
          },
        },
      }),
      this.prisma.conversationMember.findMany({
        where: { conversationId, userId: { not: senderId } },
        select: { userId: true },
      }),
    ]);

    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });

    await this.outbox
      ?.enqueue({
        aggregateType: 'Message',
        aggregateId: message.id,
        eventType: 'message:new',
        idempotencyKey: `message:${message.id}`,
        payload: {
          id: message.id,
          conversationId,
          senderId,
          body: message.body,
          createdAt: message.createdAt.toISOString(),
        },
      })
      .catch(() => undefined);

    this.realtime?.emitMessageNew(conversationId, {
      id: message.id,
      conversationId,
      senderId,
      body: message.body,
      createdAt: message.createdAt.toISOString(),
    });

    await Promise.all(
      otherMembers.map((member) =>
        this.notifications.createNotification(
          member.userId,
          'NEW_MESSAGE',
          'New direct message',
          input.body.slice(0, 100),
        ),
      ),
    );

    return message;
  }

  private async requireMembership(conversationId: string, userId: string) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { id: true },
    });
    if (!conversation) {
      throw new NotFoundException({
        code: 'CONVERSATION_NOT_FOUND',
        message: 'Conversation not found.',
      });
    }

    const membership = await this.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      select: { id: true },
    });
    if (!membership) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You are not a member of this conversation.',
      });
    }
  }
}
