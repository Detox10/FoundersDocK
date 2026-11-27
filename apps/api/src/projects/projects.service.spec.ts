import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from './projects.service';

describe('ProjectsService', () => {
  it('blocks non-owners/non-maintainers from adding members and non-members from creating tasks', async () => {
    const prisma = {
      project: { findUnique: vi.fn().mockResolvedValue({ id: 'p1' }) },
      projectMember: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({ id: 'm1', role: 'CONTRIBUTOR' })
          .mockResolvedValueOnce(null),
      },
    } as unknown as PrismaService;

    const service = new ProjectsService(prisma);

    await expect(
      service.addMember('p1', 'u1', { userId: 'u2', role: 'CONTRIBUTOR' }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    await expect(
      service.createTask('p1', 'outsider', { title: 'Unauthorized task' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
