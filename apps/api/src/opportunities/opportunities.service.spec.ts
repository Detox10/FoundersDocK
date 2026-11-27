import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { NotificationsService } from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { OpportunitiesService } from './opportunities.service';

describe('OpportunitiesService', () => {
  it('prevents applying to own opportunity or applying twice', async () => {
    const prisma = {
      opportunity: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({ id: 'opp-1', posterId: 'u1', status: 'OPEN', title: 'Role' })
          .mockResolvedValueOnce({ id: 'opp-1', posterId: 'u2', status: 'OPEN', title: 'Role' }),
      },
      opportunityApplication: {
        findUnique: vi.fn().mockResolvedValue({ id: 'app-1' }),
      },
    } as unknown as PrismaService;
    const notifications = { createNotification: vi.fn() } as unknown as NotificationsService;
    const service = new OpportunitiesService(prisma, notifications);

    await expect(service.apply('opp-1', 'u1', {})).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.apply('opp-1', 'u1', {})).rejects.toBeInstanceOf(ConflictException);
  });

  it('enforces creator-only application review and status updates', async () => {
    const prisma = {
      opportunity: {
        findUnique: vi.fn().mockResolvedValue({ id: 'opp-1', posterId: 'owner-1', title: 'Role' }),
      },
    } as unknown as PrismaService;
    const notifications = { createNotification: vi.fn() } as unknown as NotificationsService;
    const service = new OpportunitiesService(prisma, notifications);

    await expect(service.listApplications('opp-1', 'other-user')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      service.updateApplicationStatus('opp-1', 'app-1', 'other-user', { status: 'SHORTLISTED' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
