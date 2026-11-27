import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { OrganizationsService } from './organizations.service';

describe('OrganizationsService', () => {
  it('blocks non-owners/non-admins from adding organization members', async () => {
    const prisma = {
      organization: { findUnique: vi.fn().mockResolvedValue({ id: 'org-1' }) },
      organizationMember: { findUnique: vi.fn().mockResolvedValue({ role: 'MEMBER' }) },
    } as unknown as PrismaService;

    const service = new OrganizationsService(prisma);

    await expect(
      service.addMember('org-1', 'member-1', { userId: 'u2', role: 'MEMBER' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
