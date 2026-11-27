import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  it('enforces recipient ownership when marking a notification read', async () => {
    const prisma = {
      notification: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'notif-1',
          userId: 'recipient-1',
          readAt: null,
        }),
      },
    } as unknown as PrismaService;
    const service = new NotificationsService(prisma);

    await expect(service.markRead('notif-1', 'other-user')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
