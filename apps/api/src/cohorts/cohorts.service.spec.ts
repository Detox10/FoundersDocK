import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { CohortsService } from './cohorts.service';

describe('CohortsService (Batch Distribution & Judge Leaderboard)', () => {
  const OWNER_ID = '11111111-1111-4111-8111-111111111111';
  const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
  const COHORT_ID = '33333333-3333-4333-8333-333333333333';
  const PROJECT_A_ID = '44444444-4444-4444-8444-444444444444';
  const PROJECT_B_ID = '55555555-5555-4555-8555-555555555555';

  it('creates a cohort with URL-safe unique slug and uppercase FDK-* invite code', async () => {
    const createMock = vi.fn().mockImplementation(async ({ data }: { data: { slug: string; inviteCode: string; name: string; organization: string; description: string | null; ownerId: string } }) => ({
      id: COHORT_ID,
      ...data,
      createdAt: new Date('2026-12-06T12:00:00.000Z'),
      _count: { projects: 0 },
    }));

    const prisma = {
      cohort: { create: createMock },
    } as unknown as PrismaService;

    const service = new CohortsService(prisma);
    const created = await service.createCohort(OWNER_ID, {
      name: 'IIT Delhi Winter Hackathon 2026',
      organization: 'IIT Delhi E-Cell',
      description: 'Pre-demo-day user validation sprint across 50 student teams.',
    });

    expect(created.slug).toMatch(/^iit-delhi-winter-hackathon-2026-[0-9a-f]{4}$/);
    expect(created.inviteCode).toMatch(/^FDK-[A-Z2-9]{6}$/);
    expect(created.isOwner).toBe(true);
    expect(created.teamsCount).toBe(0);
  });

  it('joins by inviteCode for project owner and rejects non-owner project enrollment (403)', async () => {
    const enrolled = new Set<string>();
    const createEnroll = vi.fn().mockImplementation(async ({ data }: { data: { cohortId: string; projectId: string } }) => {
      enrolled.add(`${data.cohortId}:${data.projectId}`);
      return { id: 'cp-1', ...data };
    });

    const prisma = {
      cohort: {
        findUnique: vi.fn().mockImplementation(async ({ where }: { where: { inviteCode: string } }) =>
          where.inviteCode === 'FDK-8X2K9M'
            ? {
                id: COHORT_ID,
                slug: 'campus-build-1a2b',
                name: 'Campus Build Sprint',
                organization: 'T-Hub',
              }
            : null,
        ),
      },
      project: {
        findUnique: vi.fn().mockResolvedValue({
          id: PROJECT_A_ID,
          members: [{ userId: OWNER_ID, role: 'OWNER' }],
        }),
      },
      cohortProject: {
        findUnique: vi.fn().mockImplementation(async ({ where }: { where: { cohortId_projectId: { cohortId: string; projectId: string } } }) =>
          enrolled.has(`${where.cohortId_projectId.cohortId}:${where.cohortId_projectId.projectId}`)
            ? { id: 'cp-1' }
            : null,
        ),
        create: createEnroll,
      },
    } as unknown as PrismaService;

    const service = new CohortsService(prisma);

    await expect(
      service.joinCohort(OWNER_ID, { inviteCode: 'BAD-CODE', projectId: PROJECT_A_ID }),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      service.joinCohort(OTHER_USER_ID, { inviteCode: 'fdK-8x2k9m', projectId: PROJECT_A_ID }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const firstJoin = await service.joinCohort(OWNER_ID, {
      inviteCode: ' fdk-8x2k9m ',
      projectId: PROJECT_A_ID,
    });
    expect(firstJoin.joined).toBe(true);
    expect(firstJoin.alreadyJoined).toBe(false);
    expect(createEnroll).toHaveBeenCalledTimes(1);

    // Repeat join is idempotent
    const secondJoin = await service.joinCohort(OWNER_ID, {
      inviteCode: 'FDK-8X2K9M',
      projectId: PROJECT_A_ID,
    });
    expect(secondJoin.joined).toBe(true);
    expect(secondJoin.alreadyJoined).toBe(true);
    expect(createEnroll).toHaveBeenCalledTimes(1);
  });

  it('computes aggregate Found->Fixed->Verified stats, avgReadinessScore, and public ranking without emails', async () => {
    const now = new Date('2026-12-06T12:00:00.000Z');
    const prisma = {
      cohort: {
        findUnique: vi.fn().mockResolvedValue({
          id: COHORT_ID,
          slug: 'demo-day-cohort',
          name: 'Demo Day Sprint',
          organization: 'Founders E-Cell',
          description: 'Cohort leaderboard',
          inviteCode: 'FDK-8X2K9M',
          ownerId: OWNER_ID,
          createdAt: now,
          projects: [
            {
              project: {
                id: PROJECT_A_ID,
                name: 'AlphaWallet',
                slug: 'alphawallet',
                stage: 'BUILD',
                isPrivate: false,
                members: [
                  {
                    userId: OTHER_USER_ID,
                    role: 'OWNER',
                    user: {
                      id: OTHER_USER_ID,
                      isActive: true,
                      deletedAt: null,
                      profile: { displayName: 'Asha', username: 'asha_b' },
                    },
                  },
                ],
                testCampaigns: [
                  {
                    id: 'camp-a',
                    status: 'PUBLISHED',
                    missions: [{ id: 'm1' }],
                    submissions: [{ id: 's1', missionId: 'm1', status: 'HELPFUL' }],
                    improvements: [{ id: 'i1', submissionId: 's1', retestedAt: now }],
                  },
                ],
              },
            },
            {
              project: {
                id: PROJECT_B_ID,
                name: 'BetaNotes',
                slug: 'betanotes',
                stage: 'IDEA',
                isPrivate: false,
                members: [
                  {
                    userId: '77777777-7777-4777-8777-777777777777',
                    role: 'OWNER',
                    user: {
                      id: '77777777-7777-4777-8777-777777777777',
                      isActive: true,
                      deletedAt: null,
                      profile: { displayName: 'Vikram', username: 'vikram_v' },
                    },
                  },
                ],
                testCampaigns: [
                  {
                    id: 'camp-b',
                    status: 'PUBLISHED',
                    missions: [{ id: 'm2' }, { id: 'm3' }],
                    submissions: [{ id: 's2', missionId: 'm2', status: 'SUBMITTED' }],
                    improvements: [],
                  },
                ],
              },
            },
          ],
        }),
      },
    } as unknown as PrismaService;

    const service = new CohortsService(prisma);
    // Non-owner public view hides inviteCode
    const publicDetail = await service.getCohortBySlug('demo-day-cohort');
    expect(publicDetail.cohort.inviteCode).toBeNull();
    expect(publicDetail.stats).toEqual({
      teamsCount: 2,
      activeSprints: 2,
      totalFindings: 2,
      helpfulFindings: 1,
      shippedFixes: 1,
      verifiedRetests: 1,
      avgReadinessScore: 60, // (100 + 20) / 2
    });
    expect(publicDetail.teams[0]?.projectId).toBe(PROJECT_A_ID);
    expect(publicDetail.teams[0]?.readinessScore).toBe(100);
    expect(publicDetail.teams[0]?.reportHref).toBe('/report/camp-a');
    expect(publicDetail.teams[1]?.readinessScore).toBe(20);
    expect(JSON.stringify(publicDetail)).not.toContain('email');

    // Cohort owner view includes inviteCode
    const ownerDetail = await service.getCohortBySlug('demo-day-cohort', OWNER_ID);
    expect(ownerDetail.cohort.inviteCode).toBe('FDK-8X2K9M');
  });
});
