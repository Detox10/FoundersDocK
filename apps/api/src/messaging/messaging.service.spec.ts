import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { NotificationsService } from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { MessagingService } from './messaging.service';

describe('MessagingService', () => {
  it('blocks non-members from reading or sending messages in a conversation', async () => {
    const prisma = {
      conversation: { findUnique: vi.fn().mockResolvedValue({ id: 'conv-1' }) },
      conversationMember: { findUnique: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const notifications = { createNotification: vi.fn() } as unknown as NotificationsService;
    const service = new MessagingService(prisma, notifications);

    await expect(
      service.listMessages('conv-1', 'outsider', { page: 1, limit: 20 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.sendMessage('conv-1', 'outsider', { body: 'Hello' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('SEC-07: blocks creating a conversation when participants have a BLOCKED connection', async () => {
    const prisma = {
      user: { findMany: vi.fn().mockResolvedValue([{ id: 'u1' }, { id: 'u2' }]) },
      connectionRequest: { findFirst: vi.fn().mockResolvedValue({ id: 'conn-blocked-1' }) },
      conversation: { create: vi.fn() },
    } as unknown as PrismaService;
    const notifications = { createNotification: vi.fn() } as unknown as NotificationsService;
    const service = new MessagingService(prisma, notifications);

    await expect(
      service.createConversation('u1', { participantIds: ['u2'] }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.conversation.create).not.toHaveBeenCalled();
  });
});
