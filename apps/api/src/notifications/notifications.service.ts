import { ForbiddenException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import type { PaginationQuery } from '@innovanta/validators';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxService } from '../realtime/outbox.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(OutboxService) private readonly outbox?: OutboxService,
    @Optional() @Inject(RealtimeGateway) private readonly realtime?: RealtimeGateway,
  ) {}

  async createNotification(userId: string, type: string, title: string, body?: string) {
    // Persistence-first: Notification is committed to PostgreSQL BEFORE outbox/realtime
    const notification = await this.prisma.notification.create({
      data: {
        userId,
        type,
        title,
        body,
      },
    });

    await this.outbox
      ?.enqueue({
        aggregateType: 'Notification',
        aggregateId: notification.id,
        eventType: 'notification:new',
        idempotencyKey: `notification:${notification.id}`,
        payload: {
          id: notification.id,
          userId: notification.userId,
          type: notification.type,
          title: notification.title,
          body: notification.body ?? null,
          createdAt: notification.createdAt.toISOString(),
        },
      })
      .catch(() => undefined);

    this.realtime?.emitNotification(userId, {
      id: notification.id,
      userId: notification.userId,
      type: notification.type,
      title: notification.title,
      body: notification.body ?? null,
      createdAt: notification.createdAt.toISOString(),
    });

    return notification;
  }

  async listForUser(userId: string, query: PaginationQuery) {
    const skip = query.cursor ? 1 : (query.page - 1) * query.limit;
    const [rows, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...(query.cursor ? { cursor: { id: query.cursor } } : {}),
        skip,
        take: query.limit + 1,
        select: {
          id: true,
          type: true,
          title: true,
          body: true,
          readAt: true,
          createdAt: true,
        },
      }),
      this.prisma.notification.count({ where: { userId } }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);

    const hasMore = rows.length > query.limit;
    const items = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

    return {
      items,
      unreadCount,
      page: query.page,
      limit: query.limit,
      total,
      nextCursor,
    };
  }

  async markRead(notificationId: string, userId: string) {
    const notification = await this.prisma.notification.findUnique({
      where: { id: notificationId },
      select: { id: true, userId: true, readAt: true },
    });
    if (!notification) {
      throw new NotFoundException({
        code: 'NOTIFICATION_NOT_FOUND',
        message: 'Notification not found.',
      });
    }
    if (notification.userId !== userId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You cannot modify another user notification.',
      });
    }

    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: notification.readAt ?? new Date() },
    });
  }

  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }
}
