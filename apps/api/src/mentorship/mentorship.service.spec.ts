import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { MentorshipService } from './mentorship.service';

describe('MentorshipService', () => {
  it('blocks self-mentorship and non-mentor session acceptance', async () => {
    const prisma = {
      mentorshipSession: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'ms-1',
          mentorId: 'mentor-1',
          menteeId: 'mentee-1',
          topic: 'Architecture',
          status: 'REQUESTED',
        }),
      },
    } as unknown as PrismaService;

    const service = new MentorshipService(prisma);

    await expect(
      service.requestSession('u1', { mentorId: 'u1', topic: 'Self' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(service.respond('ms-1', 'mentee-1', 'accept')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
