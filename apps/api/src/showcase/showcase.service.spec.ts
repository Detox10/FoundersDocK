import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { ShowcaseService } from './showcase.service';

describe('ShowcaseService', () => {
  it('throws NotFoundException when adding feedback to a missing showcase', async () => {
    const prisma = {
      showcase: { findUnique: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;

    const service = new ShowcaseService(prisma);

    await expect(
      service.addFeedback('missing-id', 'u1', { comment: 'Great work' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
