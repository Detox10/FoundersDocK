import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { IdeasService } from './ideas.service';

describe('IdeasService', () => {
  it('blocks non-author from viewing a DRAFT idea or updating another user idea', async () => {
    const prisma = {
      idea: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'idea-1',
          authorId: 'owner-1',
          status: 'DRAFT',
        }),
      },
    } as unknown as PrismaService;

    const service = new IdeasService(prisma);

    await expect(service.getIdeaById('idea-1', 'other-user')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      service.updateIdea('idea-1', 'other-user', { title: 'Hijacked' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
