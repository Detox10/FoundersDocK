import { ForbiddenException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import type { PaginationQuery } from '@innovanta/validators';
import { PrismaService } from '../prisma/prisma.service';
import { OutboxService } from '../realtime/outbox.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { EmailService } from './email.service';

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(OutboxService) private readonly outbox?: OutboxService,
    @Optional() @Inject(RealtimeGateway) private readonly realtime?: RealtimeGateway,
    @Optional() @Inject(EmailService) private readonly emailService?: EmailService,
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

  async getEmailPreferences(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { emailDigestOptIn: true },
    });
    if (!user) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User account not found.' });
    }
    return { emailDigestOptIn: user.emailDigestOptIn };
  }

  async updateEmailPreferences(userId: string, emailDigestOptIn: boolean) {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { emailDigestOptIn },
      select: { emailDigestOptIn: true },
    });
    return { emailDigestOptIn: updated.emailDigestOptIn };
  }

  async previewWeeklyDigest(userId: string) {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        isActive: true,
        deletedAt: true,
        emailDigestOptIn: true,
        creditBalance: true,
        profile: { select: { displayName: true } },
      },
    });
    if (!user || !user.isActive || user.deletedAt) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User account not found.' });
    }

    const [repEvents, creditRows, openCampaigns, pendingImprovements] = await Promise.all([
      this.prisma.reputationEvent.findMany({
        where: { userId, createdAt: { gte: since } },
        select: { points: true },
      }),
      this.prisma.creditLedger.findMany({
        where: { userId, createdAt: { gte: since }, delta: { gt: 0 } },
        select: { delta: true },
      }),
      this.prisma.testCampaign.findMany({
        where: {
          status: 'PUBLISHED',
          creatorId: { not: userId },
          project: {
            isPrivate: false,
            members: { none: { userId } },
          },
        },
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        take: 3,
        select: {
          id: true,
          title: true,
          project: { select: { name: true } },
          _count: { select: { missions: true } },
        },
      }),
      this.prisma.improvementRecord.findMany({
        where: {
          retestedAt: null,
          authorId: { not: userId },
          campaign: {
            status: 'PUBLISHED',
            creatorId: { not: userId },
            project: { isPrivate: false },
          },
        },
        orderBy: { shippedAt: 'desc' },
        take: 3,
        select: {
          id: true,
          campaignId: true,
          title: true,
          project: { select: { name: true } },
        },
      }),
    ]);

    const newReputationPoints = repEvents.reduce((sum, ev) => sum + ev.points, 0);
    const newCreditsEarned = creditRows.reduce((sum, row) => sum + row.delta, 0);

    const summary = {
      userId: user.id,
      emailDigestOptIn: user.emailDigestOptIn,
      periodDays: 7,
      newReputationPoints,
      newCreditsEarned,
      creditBalance: user.creditBalance,
      openCampaignsNeedingTesters: openCampaigns.map((c) => ({
        id: c.id,
        title: c.title,
        projectName: c.project.name,
        missionsCount: c._count.missions,
      })),
      pendingRetests: pendingImprovements.map((imp) => ({
        improvementId: imp.id,
        campaignId: imp.campaignId,
        title: imp.title,
        projectName: imp.project.name,
      })),
    };

    const subject = `FoundersDocK Weekly Digest — +${newReputationPoints} Rep · +${newCreditsEarned} Credits`;
    const bodyLines = [
      `Hi ${user.profile?.displayName ?? 'Builder'}, here is your last 7 days on FoundersDocK:`,
      `• New Reputation Earned: +${newReputationPoints} Rep`,
      `• Sprint Credits Earned: +${newCreditsEarned} (Current balance: ${user.creditBalance})`,
      `• Open Sprints Needing Testers: ${summary.openCampaignsNeedingTesters.length}`,
      `• Pending Independent Retests (+5 Rep / +1 Credit): ${summary.pendingRetests.length}`,
    ];

    let sent = false;
    if (
      this.emailService &&
      user.emailDigestOptIn &&
      !user.email.endsWith('@deleted.foundersdock.invalid')
    ) {
      const delivery = await this.emailService.sendNotification({
        toEmail: user.email,
        subject,
        heading: 'Your 7-Day FoundersDocK Digest',
        bodyLines,
        ctaLabel: 'Open Validation Lab',
        ctaPath: '/validate',
      });
      sent = delivery.delivered;
    }

    return {
      sent,
      subject,
      previewText: bodyLines.join('\n'),
      summary,
    };
  }
}
