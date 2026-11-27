import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { ModerationService } from './moderation.service';

describe('ModerationService', () => {
  it('restricts moderation queue, report review, and audit logs to ADMIN role', async () => {
    const prisma = {} as PrismaService;
    const service = new ModerationService(prisma);

    await expect(service.listReports('MEMBER', { page: 1, limit: 20 })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      service.reviewReport('rep-1', 'u1', 'MEMBER', { status: 'RESOLVED' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.listAuditLogs('MEMBER', { page: 1, limit: 20 })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('creates report and audit log in a transaction for authenticated reporters', async () => {
    const createReport = vi.fn().mockResolvedValue({ id: 'rep-1', status: 'OPEN' });
    const createAudit = vi.fn().mockResolvedValue({ id: 'aud-1' });
    const prisma = {
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          moderationReport: { create: createReport },
          auditLog: { create: createAudit },
        }),
      ),
    } as unknown as PrismaService;
    const service = new ModerationService(prisma);

    const report = await service.submitReport('u1', {
      targetType: 'IDEA',
      targetId: '11111111-1111-4111-8111-111111111111',
      reason: 'Spam content',
    });

    expect(report).toEqual({ id: 'rep-1', status: 'OPEN' });
    expect(createAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'REPORT_SUBMITTED', actorId: 'u1' }),
      }),
    );
  });
});
