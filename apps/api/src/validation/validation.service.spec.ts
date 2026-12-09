import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { safePublicUrlSchema } from '@innovanta/validators';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import {
  buildValidationBadgeSvg,
  computeActiveWeeksStreak,
  escapeXml,
  ValidationService,
} from './validation.service';

describe('ValidationService (Validation Lab & Proof-of-Impact Anti-Abuse)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const OWNER_ID = '11111111-1111-4111-8111-111111111111';
  const CONTRIBUTOR_ID = '22222222-2222-4222-8222-222222222222';
  const TESTER_ID = '33333333-3333-4333-8333-333333333333';
  const PROJECT_ID = '44444444-4444-4444-8444-444444444444';
  const CAMPAIGN_ID = '55555555-5555-4555-8555-555555555555';
  const MISSION_ID = '66666666-6666-4666-8666-666666666666';
  const SUBMISSION_ID = '77777777-7777-4777-8777-777777777777';
  const IMPROVEMENT_ID = '88888888-8888-4888-8888-888888888888';

  it('blocks non-maintainers from creating/publishing campaigns and reviewing submissions (403)', async () => {
    const prisma = {
      project: { findUnique: vi.fn().mockResolvedValue({ id: PROJECT_ID }) },
      projectMember: {
        findUnique: vi.fn().mockResolvedValue({ id: 'pm1', role: 'CONTRIBUTOR' }),
      },
      testCampaign: {
        findUnique: vi.fn().mockResolvedValue({
          id: CAMPAIGN_ID,
          creatorId: OWNER_ID,
          status: 'DRAFT',
          project: { id: PROJECT_ID, members: [{ userId: OWNER_ID, role: 'OWNER' }] },
        }),
      },
      testSubmission: {
        findUnique: vi.fn().mockResolvedValue({
          id: SUBMISSION_ID,
          campaignId: CAMPAIGN_ID,
          testerId: TESTER_ID,
          campaign: {
            id: CAMPAIGN_ID,
            projectId: PROJECT_ID,
            creatorId: OWNER_ID,
            project: { id: PROJECT_ID, name: 'Test Proj', members: [{ userId: OWNER_ID, role: 'OWNER' }] },
          },
          mission: { id: MISSION_ID, title: 'Mission 1' },
        }),
      },
    } as unknown as PrismaService;

    const usersService = new UsersService(prisma);
    const service = new ValidationService(prisma, usersService);

    await expect(
      service.createCampaign(CONTRIBUTOR_ID, {
        projectId: PROJECT_ID,
        title: 'Beta Validation',
        summary: 'Detailed summary of validation goals for testers.',
        missions: [],
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    await expect(service.publishCampaign(CAMPAIGN_ID, CONTRIBUTOR_ID)).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    await expect(
      service.reviewSubmission(SUBMISSION_ID, CONTRIBUTOR_ID, { status: 'HELPFUL' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects publishing a campaign with 0 missions (400)', async () => {
    const prisma = {
      testCampaign: {
        findUnique: vi.fn().mockResolvedValue({
          id: CAMPAIGN_ID,
          creatorId: OWNER_ID,
          status: 'DRAFT',
          project: { id: PROJECT_ID, members: [{ userId: OWNER_ID, role: 'OWNER' }] },
        }),
      },
      testMission: {
        count: vi.fn().mockResolvedValue(0),
      },
    } as unknown as PrismaService;

    const service = new ValidationService(prisma, new UsersService(prisma));

    await expect(service.publishCampaign(CAMPAIGN_ID, OWNER_ID)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('blocks campaign creator and project maintainers from self-testing (403) and blocks duplicate mission submissions (409) with 0 raw points', async () => {
    const createSubmission = vi.fn().mockResolvedValue({
      id: SUBMISSION_ID,
      status: 'SUBMITTED',
    });
    const createReputation = vi.fn();

    const prisma = {
      testCampaign: {
        findUnique: vi.fn().mockResolvedValue({
          id: CAMPAIGN_ID,
          creatorId: OWNER_ID,
          status: 'PUBLISHED',
          project: {
            id: PROJECT_ID,
            members: [
              { userId: OWNER_ID, role: 'OWNER' },
              { userId: CONTRIBUTOR_ID, role: 'MAINTAINER' },
            ],
          },
        }),
      },
      testMission: {
        findUnique: vi.fn().mockResolvedValue({ id: MISSION_ID, campaignId: CAMPAIGN_ID }),
      },
      testSubmission: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ id: SUBMISSION_ID }),
        create: createSubmission,
      },
      reputationEvent: {
        create: createReputation,
      },
    } as unknown as PrismaService;

    const service = new ValidationService(prisma, new UsersService(prisma));

    // Creator blocked from self-testing
    await expect(
      service.submitFindings(CAMPAIGN_ID, OWNER_ID, {
        missionId: MISSION_ID,
        findings: 'Self-submitted findings should never be permitted.',
        severity: 'MEDIUM',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Maintainer blocked from self-testing
    await expect(
      service.submitFindings(CAMPAIGN_ID, CONTRIBUTOR_ID, {
        missionId: MISSION_ID,
        findings: 'Maintainer self-submitted findings should be blocked.',
        severity: 'HIGH',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Independent tester succeeds with SUBMITTED status and 0 reputation awarded
    const sub = await service.submitFindings(CAMPAIGN_ID, TESTER_ID, {
      missionId: MISSION_ID,
      findings: 'Password reset flow loses focus state on mobile Chrome.',
      severity: 'HIGH',
    });
    expect(sub.status).toBe('SUBMITTED');
    expect(createSubmission).toHaveBeenCalledTimes(1);
    expect(createReputation).not.toHaveBeenCalled();

    // Duplicate submission on same (missionId, testerId) blocked with 409 Conflict
    await expect(
      service.submitFindings(CAMPAIGN_ID, TESTER_ID, {
        missionId: MISSION_ID,
        findings: 'Duplicate attempt for extra credit.',
        severity: 'LOW',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('awards +10 VERIFIED_FEEDBACK and +1 credit exactly once on HELPFUL review and never double-awards on repeat review', async () => {
    const reputationStore: Array<{ type: string; points: number }> = [];
    const creditStore: Array<{ delta: number; reason: string }> = [];
    const tx = {
      testSubmission: {
        update: vi.fn().mockResolvedValue({ id: SUBMISSION_ID, status: 'HELPFUL' }),
      },
      reputationEvent: {
        findUnique: vi.fn().mockImplementation(async () =>
          reputationStore.length > 0 ? { id: 'rep1' } : null,
        ),
        create: vi.fn().mockImplementation(async ({ data }: { data: { type: string; points: number } }) => {
          reputationStore.push({ type: data.type, points: data.points });
          return { id: 'rep1', ...data };
        }),
      },
      user: {
        update: vi.fn().mockResolvedValue({ id: TESTER_ID, creditBalance: 3 }),
      },
      creditLedger: {
        create: vi.fn().mockImplementation(async ({ data }: { data: { delta: number; reason: string } }) => {
          creditStore.push({ delta: data.delta, reason: data.reason });
          return { id: 'cred1', ...data };
        }),
      },
    };

    const prisma = {
      testSubmission: {
        findUnique: vi.fn().mockResolvedValue({
          id: SUBMISSION_ID,
          campaignId: CAMPAIGN_ID,
          testerId: TESTER_ID,
          campaign: {
            id: CAMPAIGN_ID,
            projectId: PROJECT_ID,
            creatorId: OWNER_ID,
            project: {
              id: PROJECT_ID,
              name: 'Project Alpha',
              members: [{ userId: OWNER_ID, role: 'OWNER' }],
            },
          },
          mission: { id: MISSION_ID, title: 'Mobile Keyboard Flow' },
        }),
      },
      $transaction: vi.fn().mockImplementation(async (cb: (client: typeof tx) => unknown) => cb(tx)),
    } as unknown as PrismaService;

    const service = new ValidationService(prisma, new UsersService(prisma));

    // Self-review forbidden even if somehow called
    await expect(
      service.reviewSubmission(SUBMISSION_ID, TESTER_ID, { status: 'HELPFUL' }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // First HELPFUL review awards +10 points and +1 credit
    await service.reviewSubmission(SUBMISSION_ID, OWNER_ID, {
      status: 'HELPFUL',
      reviewNote: 'Reproduced and fixed.',
    });
    expect(reputationStore).toEqual([{ type: 'VERIFIED_FEEDBACK', points: 10 }]);
    expect(creditStore).toEqual([{ delta: 1, reason: 'HELPFUL_FINDING' }]);

    // Re-marking HELPFUL does NOT double-award
    await service.reviewSubmission(SUBMISSION_ID, OWNER_ID, {
      status: 'HELPFUL',
      reviewNote: 'Reviewed again.',
    });
    expect(reputationStore).toHaveLength(1);
    expect(creditStore).toHaveLength(1);
  });

  it('logs ImprovementRecord, awards +5 Rep and +1 credit once on independent retest, and blocks self-retest (403) and duplicate retest (409)', async () => {
    const reputationCreated = vi.fn().mockResolvedValue({ id: 'rep2', points: 5 });
    const creditUserUpdate = vi.fn().mockResolvedValue({ id: TESTER_ID, creditBalance: 3 });
    const creditLedgerCreate = vi.fn().mockResolvedValue({ id: 'cred2', delta: 1 });
    let retested = false;

    const tx = {
      improvementRecord: {
        update: vi.fn().mockImplementation(async () => {
          retested = true;
          return { id: IMPROVEMENT_ID, retestedById: TESTER_ID };
        }),
      },
      reputationEvent: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: reputationCreated,
      },
      user: {
        update: creditUserUpdate,
      },
      creditLedger: {
        create: creditLedgerCreate,
      },
    };

    const prisma = {
      testCampaign: {
        findUnique: vi.fn().mockResolvedValue({
          id: CAMPAIGN_ID,
          projectId: PROJECT_ID,
          creatorId: OWNER_ID,
          project: { id: PROJECT_ID, members: [{ userId: OWNER_ID, role: 'OWNER' }] },
        }),
      },
      testSubmission: {
        findUnique: vi.fn().mockResolvedValue({
          id: SUBMISSION_ID,
          campaignId: CAMPAIGN_ID,
          status: 'HELPFUL',
        }),
      },
      improvementRecord: {
        create: vi.fn().mockResolvedValue({ id: IMPROVEMENT_ID, title: 'Fixed focus ring' }),
        findUnique: vi.fn().mockImplementation(async () => ({
          id: IMPROVEMENT_ID,
          projectId: PROJECT_ID,
          campaignId: CAMPAIGN_ID,
          authorId: OWNER_ID,
          title: 'Fixed focus ring',
          retestedById: retested ? TESTER_ID : null,
          retestedAt: retested ? new Date() : null,
          campaign: { id: CAMPAIGN_ID, creatorId: OWNER_ID },
          project: {
            id: PROJECT_ID,
            members: [
              { userId: OWNER_ID, role: 'OWNER' },
              { userId: CONTRIBUTOR_ID, role: 'MAINTAINER' },
            ],
          },
        })),
      },
      $transaction: vi.fn().mockImplementation(async (cb: (client: typeof tx) => unknown) => cb(tx)),
    } as unknown as PrismaService;

    const service = new ValidationService(prisma, new UsersService(prisma));

    const improvement = await service.logImprovement(CAMPAIGN_ID, OWNER_ID, {
      submissionId: SUBMISSION_ID,
      title: 'Fixed focus ring',
      description: 'Updated keyboard navigation focus styling across mobile viewports.',
    });
    expect(improvement.id).toBe(IMPROVEMENT_ID);

    // Author & maintainer blocked from self-retesting (403)
    await expect(
      service.retestImprovement(IMPROVEMENT_ID, OWNER_ID, { retestNote: 'Self-verified.' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.retestImprovement(IMPROVEMENT_ID, CONTRIBUTOR_ID, { retestNote: 'Maintainer check.' }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Independent tester retest awards +5 points and +1 credit once
    await service.retestImprovement(IMPROVEMENT_ID, TESTER_ID, {
      retestNote: 'Verified fix on iOS Safari and Chrome 390px.',
    });
    expect(reputationCreated).toHaveBeenCalledTimes(1);
    expect(creditUserUpdate).toHaveBeenCalledWith({
      where: { id: TESTER_ID },
      data: { creditBalance: { increment: 1 } },
    });
    expect(creditLedgerCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: TESTER_ID,
        delta: 1,
        reason: 'FIX_RETEST',
        referenceType: 'ImprovementRecord',
        referenceId: IMPROVEMENT_ID,
      }),
    });
    expect(reputationCreated).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'IMPROVEMENT_RETESTED',
          points: 5,
          userId: TESTER_ID,
          verifiedById: OWNER_ID,
        }),
      }),
    );

    // Duplicate retest blocked with 409 Conflict
    await expect(
      service.retestImprovement(IMPROVEMENT_ID, '99999999-9999-4999-8999-999999999999', {
        retestNote: 'Attempted second retest.',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('enforces PRIVATE profile visibility on GET /validation/impact/:identifier (403)', async () => {
    const prisma = {
      profile: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'prof1',
          userId: TESTER_ID,
          username: 'private_tester',
          displayName: 'Private Tester',
          visibility: 'PRIVATE',
          user: { id: TESTER_ID, role: 'MEMBER' },
        }),
      },
    } as unknown as PrismaService;

    const service = new ValidationService(prisma, new UsersService(prisma));

    await expect(service.getImpactByIdentifier('private_tester', OWNER_ID)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('ranks public contributors by ReputationEvent sum while excluding PRIVATE/CONNECTIONS profiles and never exposing email', async () => {
    const USER_TOP = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const USER_SECOND = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const USER_PRIVATE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const USER_CONN = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

    const findMany = vi.fn().mockResolvedValue([
      {
        userId: USER_SECOND,
        type: 'VERIFIED_FEEDBACK',
        points: 10,
        user: {
          id: USER_SECOND,
          email: 'leak-check@innovanta.test',
          profile: {
            displayName: 'Second Public',
            username: 'second_pub',
            headline: 'QA Engineer',
            visibility: 'PUBLIC',
          },
        },
      },
      {
        userId: USER_TOP,
        type: 'VERIFIED_FEEDBACK',
        points: 10,
        user: {
          id: USER_TOP,
          profile: {
            displayName: 'Top Public',
            username: 'top_pub',
            headline: 'Lead Validator',
            visibility: 'PUBLIC',
          },
        },
      },
      {
        userId: USER_TOP,
        type: 'IMPROVEMENT_RETESTED',
        points: 5,
        user: {
          id: USER_TOP,
          profile: {
            displayName: 'Top Public',
            username: 'top_pub',
            headline: 'Lead Validator',
            visibility: 'PUBLIC',
          },
        },
      },
      {
        userId: USER_PRIVATE,
        type: 'VERIFIED_FEEDBACK',
        points: 100,
        user: {
          id: USER_PRIVATE,
          profile: {
            displayName: 'Hidden Private',
            username: 'hidden_priv',
            headline: null,
            visibility: 'PRIVATE',
          },
        },
      },
      {
        userId: USER_CONN,
        type: 'VERIFIED_FEEDBACK',
        points: 50,
        user: {
          id: USER_CONN,
          profile: {
            displayName: 'Connections Only',
            username: 'conn_only',
            headline: null,
            visibility: 'CONNECTIONS',
          },
        },
      },
    ]);

    const prisma = {
      reputationEvent: { findMany },
    } as unknown as PrismaService;

    const service = new ValidationService(prisma, new UsersService(prisma));
    const res = await service.getLeaderboard(5);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { user: { profile: { is: { visibility: 'PUBLIC' } } } },
      }),
    );
    expect(res.limit).toBe(5);
    expect(res.items).toHaveLength(2);
    expect(res.items[0]).toEqual({
      userId: USER_TOP,
      displayName: 'Top Public',
      username: 'top_pub',
      headline: 'Lead Validator',
      totalReputationPoints: 15,
      verifiedFeedbackCount: 1,
      retestedImprovementsCount: 1,
    });
    expect(res.items[1]).toEqual({
      userId: USER_SECOND,
      displayName: 'Second Public',
      username: 'second_pub',
      headline: 'QA Engineer',
      totalReputationPoints: 10,
      verifiedFeedbackCount: 1,
      retestedImprovementsCount: 0,
    });
    for (const item of res.items) {
      expect('email' in item).toBe(false);
    }
  });

  it('computes deterministic 0-100 Readiness Score, band, severity breakdown, and Found->Fixed->Verified timeline', async () => {
    const now = new Date('2026-12-06T12:00:00Z');
    const prisma = {
      testCampaign: {
        findUnique: vi.fn().mockResolvedValue({
          id: CAMPAIGN_ID,
          creatorId: OWNER_ID,
          title: 'Android & UPI Sprint',
          summary: 'Validate low-end Android scrolling and UPI checkout fallbacks.',
          targetUrl: 'https://staging.foundersdock.app',
          status: 'PUBLISHED',
          publishedAt: now,
          closedAt: null,
          createdAt: now,
          project: {
            id: PROJECT_ID,
            name: 'FoundersDocK Mobile',
            slug: 'foundersdock-mobile',
            stage: 'BUILD',
            isPrivate: false,
            members: [{ userId: OWNER_ID, role: 'OWNER' }],
          },
          missions: [
            { id: 'm1', title: 'Low-End Android Check' },
            { id: 'm2', title: 'UPI & Checkout Flow' },
          ],
          submissions: [
            {
              id: 's1',
              campaignId: CAMPAIGN_ID,
              missionId: 'm1',
              testerId: TESTER_ID,
              findings: 'List jank below 3GB RAM on Discover cards.',
              severity: 'HIGH',
              status: 'HELPFUL',
              createdAt: now,
              mission: { id: 'm1', title: 'Low-End Android Check' },
              tester: { id: TESTER_ID, profile: { displayName: 'Asha QA', username: 'asha_qa' } },
            },
            {
              id: 's2',
              campaignId: CAMPAIGN_ID,
              missionId: 'm2',
              testerId: 'tester-2',
              findings: 'UPI fallback timer stayed visible after cancellation.',
              severity: 'CRITICAL',
              status: 'SUBMITTED',
              createdAt: now,
              mission: { id: 'm2', title: 'UPI & Checkout Flow' },
              tester: { id: 'tester-2', profile: { displayName: 'Ravi', username: 'ravi_dev' } },
            },
          ],
          improvements: [
            {
              id: 'imp1',
              title: 'Debounced Discover list virtualization',
              description: 'Reduced GPU overdraw on low-RAM Android devices.',
              releaseUrl: 'https://github.com/org/repo/pull/42',
              shippedAt: now,
              retestedAt: now,
              retestNote: 'Confirmed smooth 60fps scroll on Redmi.',
              submissionId: 's1',
              retestedBy: { id: 'tester-2', profile: { displayName: 'Ravi', username: 'ravi_dev' } },
              submission: {
                id: 's1',
                findings: 'List jank below 3GB RAM on Discover cards.',
                severity: 'HIGH',
                tester: { id: TESTER_ID, profile: { displayName: 'Asha QA', username: 'asha_qa' } },
              },
            },
          ],
        }),
      },
    } as unknown as PrismaService;

    const service = new ValidationService(prisma, new UsersService(prisma));
    const report = await service.getCampaignReport(CAMPAIGN_ID);

    // 2/2 missions covered (40) + 1/1 helpful resolved (35) + 1/1 retested (25) = 100
    expect(report.readinessScore).toBe(100);
    expect(report.readinessBand).toBe('Launch Ready');
    expect(report.stats).toEqual({
      totalMissions: 2,
      coveredMissions: 2,
      totalSubmissions: 2,
      helpfulCount: 1,
      blockerCount: 2,
      shippedFixes: 1,
      verifiedRetests: 1,
    });
    expect(report.severityBreakdown).toEqual({ LOW: 0, MEDIUM: 0, HIGH: 1, CRITICAL: 1 });
    expect(report.topFindings).toHaveLength(1);
    expect(report.topFindings[0]?.tester.profile?.username).toBe('asha_qa');
    expect(report.timeline).toHaveLength(1);
    expect(report.timeline[0]?.retestedAt).toEqual(now);
    expect(JSON.stringify(report)).not.toContain('email');
  });

  it('escapes XML characters in README SVG badges and returns 404 fallback SVG for deleted or missing users', async () => {
    const escaped = escapeXml('<script>alert("xss")</script> & \'test\'');
    expect(escaped).not.toContain('<script>');
    expect(escaped).toContain('&lt;script&gt;');
    expect(escaped).toContain('&amp;');
    expect(escaped).toContain('&quot;');
    expect(escaped).toContain('&#39;');

    const rawSvg = buildValidationBadgeSvg('25 Rep · 2 Verified', true);
    expect(rawSvg).toContain('<svg');
    expect(rawSvg).toContain('FoundersDocK');
    expect(rawSvg).toContain('25 Rep · 2 Verified');

    const prismaDeleted = {
      profile: {
        findFirst: vi.fn().mockResolvedValue({
          userId: TESTER_ID,
          visibility: 'PUBLIC',
          user: { isActive: false, deletedAt: new Date() },
        }),
      },
      reputationEvent: { findMany: vi.fn() },
    } as unknown as PrismaService;

    const serviceDeleted = new ValidationService(prismaDeleted, new UsersService(prismaDeleted));
    const deletedRes = await serviceDeleted.getBadgeSvgByUsername('deleted_user.svg');
    expect(deletedRes.found).toBe(false);
    expect(deletedRes.svg).toContain('Profile Not Found');

    const prismaActive = {
      profile: {
        findFirst: vi.fn().mockResolvedValue({
          userId: TESTER_ID,
          visibility: 'PUBLIC',
          user: { isActive: true, deletedAt: null },
        }),
      },
      reputationEvent: {
        findMany: vi.fn().mockResolvedValue([
          { type: 'VERIFIED_FEEDBACK', points: 10 },
          { type: 'IMPROVEMENT_RETESTED', points: 5 },
        ]),
      },
    } as unknown as PrismaService;

    const serviceActive = new ValidationService(prismaActive, new UsersService(prismaActive));
    const activeRes = await serviceActive.getBadgeSvgByUsername('asha_qa.svg');
    expect(activeRes.found).toBe(true);
    expect(activeRes.svg).toContain('15 Rep · 1 Verified');
  });

  it('enforces Give-to-Get credits: blocks campaign launch at 0 balance and decrements 1 credit + records ledger when balance >= 1', async () => {
    const txNoCredit = {
      user: {
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      testCampaign: { create: vi.fn() },
      creditLedger: { create: vi.fn() },
    };

    const prismaNoCredit = {
      project: { findUnique: vi.fn().mockResolvedValue({ id: PROJECT_ID }) },
      projectMember: { findUnique: vi.fn().mockResolvedValue({ id: 'pm1', role: 'OWNER' }) },
      $transaction: vi.fn().mockImplementation(async (cb: (client: typeof txNoCredit) => unknown) =>
        cb(txNoCredit),
      ),
    } as unknown as PrismaService;

    const serviceNoCredit = new ValidationService(
      prismaNoCredit,
      new UsersService(prismaNoCredit),
    );

    await expect(
      serviceNoCredit.createCampaign(OWNER_ID, {
        projectId: PROJECT_ID,
        title: 'Sprint Blocked By Credits',
        summary: 'Needs at least 1 credit to launch this sprint.',
        missions: [],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(txNoCredit.testCampaign.create).not.toHaveBeenCalled();

    const ledgerCreate = vi.fn().mockResolvedValue({ id: 'led1', delta: -1 });
    const txWithCredit = {
      user: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      testCampaign: {
        create: vi.fn().mockResolvedValue({
          id: CAMPAIGN_ID,
          title: 'Sprint Allowed',
          missions: [],
        }),
      },
      creditLedger: { create: ledgerCreate },
    };

    const prismaWithCredit = {
      project: { findUnique: vi.fn().mockResolvedValue({ id: PROJECT_ID }) },
      projectMember: { findUnique: vi.fn().mockResolvedValue({ id: 'pm1', role: 'OWNER' }) },
      $transaction: vi.fn().mockImplementation(async (cb: (client: typeof txWithCredit) => unknown) =>
        cb(txWithCredit),
      ),
      user: {
        findUnique: vi.fn().mockResolvedValue({ creditBalance: 1 }),
      },
      creditLedger: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'led1',
            userId: OWNER_ID,
            delta: -1,
            reason: 'CAMPAIGN_LAUNCH',
            referenceType: 'TestCampaign',
            referenceId: CAMPAIGN_ID,
            createdAt: new Date(),
          },
        ]),
      },
    } as unknown as PrismaService;

    const serviceWithCredit = new ValidationService(
      prismaWithCredit,
      new UsersService(prismaWithCredit),
    );

    const created = await serviceWithCredit.createCampaign(OWNER_ID, {
      projectId: PROJECT_ID,
      title: 'Sprint Allowed',
      summary: 'Launches smoothly when user has at least 1 credit.',
      missions: [],
    });
    expect(created.id).toBe(CAMPAIGN_ID);
    expect(txWithCredit.user.updateMany).toHaveBeenCalledWith({
      where: { id: OWNER_ID, creditBalance: { gte: 1 } },
      data: { creditBalance: { decrement: 1 } },
    });
    expect(ledgerCreate).toHaveBeenCalledWith({
      data: {
        userId: OWNER_ID,
        delta: -1,
        reason: 'CAMPAIGN_LAUNCH',
        referenceType: 'TestCampaign',
        referenceId: CAMPAIGN_ID,
      },
    });

    const credits = await serviceWithCredit.getCredits(OWNER_ID);
    expect(credits.balance).toBe(1);
    expect(credits.ledger).toHaveLength(1);
  });

  it('rejects XSS/SSRF URLs in safePublicUrlSchema and accepts valid public https URLs', () => {
    expect(safePublicUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
    expect(safePublicUrlSchema.safeParse('http://127.0.0.1:4000').success).toBe(false);
    expect(safePublicUrlSchema.safeParse('http://169.254.169.254/latest/meta-data').success).toBe(false);
    expect(safePublicUrlSchema.safeParse('http://192.168.1.1').success).toBe(false);
    expect(safePublicUrlSchema.safeParse('https://user:pass@example.com').success).toBe(false);
    expect(safePublicUrlSchema.safeParse('https://example.com/demo').success).toBe(true);
  });

  it('computes deterministic HMAC-SHA256 proof fingerprints, verifies intact vs tampered proofs, and runs deterministic smart triage', async () => {
    const now = new Date('2026-12-01T10:00:00.000Z');
    const campaignMock = {
      id: CAMPAIGN_ID,
      title: 'Triage & Proof Sprint',
      summary: 'Verifies HMAC fingerprint & Jaccard triage ranking.',
      targetUrl: 'https://example.com',
      status: 'OPEN',
      createdAt: now,
      project: {
        id: PROJECT_ID,
        name: 'FoundersDocK Probe',
        slug: 'foundersdock-probe',
        stage: 'MVP',
        isPrivate: false,
        members: [{ userId: OWNER_ID, role: 'OWNER' }],
      },
      missions: [
        { id: 'm1', title: 'Checkout Payment Flow' },
        { id: 'm2', title: 'Footer Layout' },
      ],
      submissions: [
        {
          id: 's1',
          campaignId: CAMPAIGN_ID,
          missionId: 'm1',
          testerId: TESTER_ID,
          findings: 'Checkout payment button freezes on mobile Safari after clicking pay',
          severity: 'CRITICAL',
          status: 'HELPFUL',
          createdAt: now,
          mission: { id: 'm1', title: 'Checkout Payment Flow' },
          tester: { id: TESTER_ID, profile: { displayName: 'Tester One', username: 't1' } },
        },
        {
          id: 's2',
          campaignId: CAMPAIGN_ID,
          missionId: 'm1',
          testerId: 'tester-2',
          findings: 'Checkout payment button freezes on mobile after clicking pay button',
          severity: 'CRITICAL',
          status: 'SUBMITTED',
          createdAt: now,
          mission: { id: 'm1', title: 'Checkout Payment Flow' },
          tester: { id: 'tester-2', profile: { displayName: 'Tester Two', username: 't2' } },
        },
        {
          id: 's3',
          campaignId: CAMPAIGN_ID,
          missionId: 'm2',
          testerId: 'tester-3',
          findings: 'Minor typo inside footer copyright spacing label',
          severity: 'MEDIUM',
          status: 'SUBMITTED',
          createdAt: now,
          mission: { id: 'm2', title: 'Footer Layout' },
          tester: { id: 'tester-3', profile: { displayName: 'Tester Three', username: 't3' } },
        },
      ],
      improvements: [],
    };

    const prisma = {
      testCampaign: {
        findUnique: vi.fn().mockResolvedValue(campaignMock),
      },
    } as unknown as PrismaService;

    const service = new ValidationService(prisma, new UsersService(prisma));
    const report = await service.getCampaignReport(CAMPAIGN_ID);
    expect(report.trustProof.fingerprint).toMatch(/^FDK-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(report.trustProof.uniqueTesters).toBe(3);
    expect(report.trustProof.checks.length).toBeGreaterThan(0);

    const validVerify = await service.verifyCampaignProof(
      CAMPAIGN_ID,
      report.trustProof.fingerprint,
    );
    expect(validVerify.valid).toBe(true);

    const tamperedVerify = await service.verifyCampaignProof(CAMPAIGN_ID, 'FDK-0000-0000-0000');
    expect(tamperedVerify.valid).toBe(false);

    const triage = await service.getCampaignTriage(CAMPAIGN_ID);
    expect(triage.engine).toBe('deterministic-local');
    expect(triage.totalSubmissions).toBe(3);
    expect(triage.uniqueIssuesCount).toBe(2); // s1 + s2 merged via Jaccard >= 0.4, s3 separate
    expect(triage.duplicatesMerged).toBe(1);
    expect(triage.prioritizedFixes[0]?.severity).toBe('BLOCKER');
    expect(triage.prioritizedFixes[0]?.reportsCount).toBe(2);
    expect(triage.prioritizedFixes[1]?.severity).toBe('MINOR');
    expect(triage.bottleneckMission?.id).toBe('m1');
    expect(triage.projectedReadinessGain).toBeGreaterThan(0);
  });

  it('pays +1 REFERRAL_VERIFIED_TESTER credit ONCE on first verified helpful finding and blocks self-referral or duplicates', async () => {
    const REFERRER_ID = '99999999-9999-4999-8999-999999999999';
    const balances = new Map<string, number>([
      [TESTER_ID, 2],
      [REFERRER_ID, 2],
    ]);
    let referralRewarded = false;
    let repCount = 0;
    const ledgerEntries: Array<{ userId: string; delta: number; reason: string }> = [];

    const tx = {
      testSubmission: {
        update: vi.fn().mockResolvedValue({ id: SUBMISSION_ID, status: 'HELPFUL' }),
      },
      reputationEvent: {
        findUnique: vi.fn().mockImplementation(async () => (repCount > 0 ? { id: 'rep-ref-1' } : null)),
        create: vi.fn().mockImplementation(async () => {
          repCount += 1;
          return { id: 'rep-ref-1' };
        }),
      },
      user: {
        findUnique: vi.fn().mockImplementation(async () => ({
          id: TESTER_ID,
          referredByUserId: REFERRER_ID,
          referralRewarded,
        })),
        update: vi.fn().mockImplementation(async ({ where, data }: { where: { id: string }; data: { creditBalance: { increment: number } } }) => {
          balances.set(where.id, (balances.get(where.id) ?? 0) + data.creditBalance.increment);
          return { id: where.id };
        }),
        updateMany: vi.fn().mockImplementation(async ({ where, data }: { where: { id: string; referralRewarded?: boolean }; data: { referralRewarded?: boolean; creditBalance?: { increment: number } } }) => {
          if (data.referralRewarded === true) {
            if (referralRewarded) return { count: 0 };
            referralRewarded = true;
            return { count: 1 };
          }
          if (data.creditBalance?.increment) {
            balances.set(where.id, (balances.get(where.id) ?? 0) + data.creditBalance.increment);
            return { count: 1 };
          }
          return { count: 0 };
        }),
      },
      creditLedger: {
        create: vi.fn().mockImplementation(async ({ data }: { data: { userId: string; delta: number; reason: string } }) => {
          ledgerEntries.push({ userId: data.userId, delta: data.delta, reason: data.reason });
          return { id: `cl-${ledgerEntries.length}`, ...data };
        }),
      },
    };

    const prisma = {
      testSubmission: {
        findUnique: vi.fn().mockResolvedValue({
          id: SUBMISSION_ID,
          campaignId: CAMPAIGN_ID,
          testerId: TESTER_ID,
          campaign: {
            id: CAMPAIGN_ID,
            projectId: PROJECT_ID,
            creatorId: OWNER_ID,
            project: {
              id: PROJECT_ID,
              name: 'RefProj',
              members: [{ userId: OWNER_ID, role: 'OWNER' }],
            },
          },
          mission: { id: MISSION_ID, title: 'Signup Flow' },
        }),
      },
      $transaction: vi.fn().mockImplementation(async (cb: (client: typeof tx) => unknown) => cb(tx)),
    } as unknown as PrismaService;

    const service = new ValidationService(prisma, new UsersService(prisma));

    await service.reviewSubmission(SUBMISSION_ID, OWNER_ID, { status: 'HELPFUL' });
    await service.reviewSubmission(SUBMISSION_ID, OWNER_ID, { status: 'HELPFUL' });

    expect(balances.get(TESTER_ID)).toBe(3);
    expect(balances.get(REFERRER_ID)).toBe(3);
    expect(referralRewarded).toBe(true);
    expect(ledgerEntries).toEqual([
      { userId: TESTER_ID, delta: 1, reason: 'HELPFUL_FINDING' },
      { userId: REFERRER_ID, delta: 1, reason: 'REFERRAL_VERIFIED_TESTER' },
    ]);

    // Self-referral check: if referredByUserId === testerId, zero referral credit fires
    let selfCreditFired = false;
    const selfTx = {
      testSubmission: { update: vi.fn().mockResolvedValue({ id: 'sub-self', status: 'HELPFUL' }) },
      reputationEvent: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'rep-self' }),
      },
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: TESTER_ID,
          referredByUserId: TESTER_ID,
          referralRewarded: false,
        }),
        update: vi.fn().mockResolvedValue({ id: TESTER_ID }),
        updateMany: vi.fn().mockImplementation(async () => {
          selfCreditFired = true;
          return { count: 1 };
        }),
      },
      creditLedger: {
        create: vi.fn().mockResolvedValue({ id: 'cl-self' }),
      },
    };
    const selfPrisma = {
      testSubmission: prisma.testSubmission,
      $transaction: vi.fn().mockImplementation(async (cb: (client: typeof selfTx) => unknown) => cb(selfTx)),
    } as unknown as PrismaService;
    const selfService = new ValidationService(selfPrisma, new UsersService(selfPrisma));
    await selfService.reviewSubmission('sub-self', OWNER_ID, { status: 'HELPFUL' });
    expect(selfCreditFired).toBe(false);
  });

  it('renders project readiness SVG badge (200 XML-escaped) and 404 fallback SVG for missing sprints', async () => {
    const now = new Date('2026-12-01T10:00:00.000Z');
    const prisma = {
      testCampaign: {
        findUnique: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) => {
          if (where.id !== CAMPAIGN_ID) return null;
          return {
            id: CAMPAIGN_ID,
            title: 'Badge <Sprint>',
            summary: 'Public readiness badge sprint.',
            targetUrl: 'https://example.com',
            status: 'PUBLISHED',
            publishedAt: now,
            closedAt: null,
            createdAt: now,
            project: {
              id: PROJECT_ID,
              name: 'BadgeProj',
              slug: 'badgeproj',
              stage: 'BUILD',
              isPrivate: false,
              members: [{ userId: OWNER_ID, role: 'OWNER' }],
            },
            missions: [{ id: 'm1', title: 'Flow 1' }],
            submissions: [
              {
                id: 's1',
                campaignId: CAMPAIGN_ID,
                missionId: 'm1',
                testerId: TESTER_ID,
                findings: 'Finding 1',
                severity: 'HIGH',
                status: 'HELPFUL',
                createdAt: now,
                mission: { id: 'm1', title: 'Flow 1' },
                tester: { id: TESTER_ID, profile: { displayName: 'T1', username: 't1' } },
              },
            ],
            improvements: [
              {
                id: 'imp1',
                title: 'Fixed flow',
                description: 'Shipped fix',
                releaseUrl: null,
                shippedAt: now,
                retestedAt: now,
                retestNote: 'Verified clean',
                submissionId: 's1',
                retestedBy: { id: 't2', profile: { displayName: 'T2', username: 't2' } },
                submission: {
                  id: 's1',
                  findings: 'Finding 1',
                  severity: 'HIGH',
                  tester: { id: TESTER_ID, profile: { displayName: 'T1', username: 't1' } },
                },
              },
            ],
          };
        }),
      },
    } as unknown as PrismaService;

    const service = new ValidationService(prisma, new UsersService(prisma));
    const ok = await service.getCampaignBadgeSvg(CAMPAIGN_ID);
    expect(ok.found).toBe(true);
    expect(ok.svg).toContain('Readiness 100/100 · 1 Verified');
    expect(ok.svg).toContain('<svg');

    const invalid = await service.getCampaignBadgeSvg('not-a-uuid');
    expect(invalid.found).toBe(false);
    expect(invalid.svg).toContain('Sprint Not Found');

    const missing = await service.getCampaignBadgeSvg('99999999-9999-4999-8999-999999999999');
    expect(missing.found).toBe(false);
    expect(missing.svg).toContain('Sprint Not Found');
  });

  it('computes active ISO week streaks and prioritizes nextBestAction in /momentum', async () => {
    const refNow = new Date('2026-12-09T12:00:00.000Z'); // Wednesday of week 2026-W50
    const w50 = new Date('2026-12-08T10:00:00.000Z');
    const w49 = new Date('2026-12-02T10:00:00.000Z');
    const w47 = new Date('2026-11-18T10:00:00.000Z'); // Gap at w48
    expect(computeActiveWeeksStreak([w50, w49, w47], refNow)).toBe(2);
    expect(computeActiveWeeksStreak([w49, w47], refNow)).toBe(1); // Grace window on current week

    const prisma = {
      user: { findUnique: vi.fn().mockResolvedValue({ creditBalance: 0 }) },
      testSubmission: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([{ id: 'sub-wait', campaignId: CAMPAIGN_ID }]) // pendingReviews
          .mockResolvedValueOnce([{ createdAt: new Date() }]) // mySubmissions
          .mockResolvedValueOnce([]), // myReviews
      },
      improvementRecord: {
        findFirst: vi
          .fn()
          .mockResolvedValue({ id: IMPROVEMENT_ID, campaignId: CAMPAIGN_ID, title: 'Safari Bug Fix' }),
        count: vi.fn().mockResolvedValue(1),
        findMany: vi.fn().mockResolvedValue([]),
      },
      testCampaign: {
        findFirst: vi.fn().mockResolvedValue({ id: CAMPAIGN_ID, title: 'Open Sprint' }),
      },
    } as unknown as PrismaService;

    const service = new ValidationService(prisma, new UsersService(prisma));
    const momentum = await service.getMomentum(TESTER_ID);
    expect(momentum.pendingRetestsCount).toBe(1);
    expect(momentum.pendingReviewsCount).toBe(1);
    expect(momentum.activeWeeksStreak).toBeGreaterThanOrEqual(1);
    expect(momentum.creditBalance).toBe(0);
    // Priority #1 is pending retest (+5 Rep / +1 Credit)
    expect(momentum.nextBestAction.ctaLabel).toBe('Confirm Retest');
    expect(momentum.nextBestAction.rewardBadge).toContain('+5 Rep');
  });

  it('SEC-02: omits fingerprint on tampered proof verification and fails closed in prod without SESSION_SECRET', async () => {
    vi.stubEnv('SESSION_SECRET', 'test-proof-secret-key-0123456789');
    const now = new Date('2026-12-01T10:00:00.000Z');
    const prisma = {
      testCampaign: {
        findUnique: vi.fn().mockResolvedValue({
          id: CAMPAIGN_ID,
          title: 'Proof Seal Check',
          summary: 'Verify proof seal fail-closed behavior.',
          targetUrl: 'https://example.com',
          status: 'PUBLISHED',
          publishedAt: now,
          closedAt: null,
          createdAt: now,
          project: {
            id: PROJECT_ID,
            name: 'ProofProj',
            slug: 'proofproj',
            members: [{ userId: OWNER_ID }],
          },
          missions: [{ id: 'm1', title: 'Flow', instructions: 'Run flow', expectedOutcome: 'Works', orderIndex: 0 }],
          submissions: [],
          improvements: [],
        }),
      },
    } as unknown as PrismaService;

    const service = new ValidationService(prisma, new UsersService(prisma));
    const report = await service.getCampaignReport(CAMPAIGN_ID);
    const validRes = await service.verifyCampaignProof(CAMPAIGN_ID, report.trustProof.fingerprint);
    expect(validRes.valid).toBe(true);
    expect(validRes.fingerprint).toBe(report.trustProof.fingerprint);

    const invalidRes = await service.verifyCampaignProof(CAMPAIGN_ID, 'FDK-0000-0000-0000');
    expect(invalidRes.valid).toBe(false);
    expect('fingerprint' in invalidRes).toBe(false);

    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SESSION_SECRET', '');
    await expect(service.getCampaignReport(CAMPAIGN_ID)).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });

  it('SEC-06: blocks concurrent retestImprovement race via atomic updateMany and maps P2002 to 409 Conflict', async () => {
    const prisma = {
      improvementRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: IMPROVEMENT_ID,
          campaignId: CAMPAIGN_ID,
          projectId: PROJECT_ID,
          submissionId: SUBMISSION_ID,
          authorId: OWNER_ID,
          retestedById: null,
          retestedAt: null,
          campaign: { id: CAMPAIGN_ID, creatorId: OWNER_ID },
          project: { members: [{ userId: OWNER_ID, role: 'OWNER' }] },
          submission: { testerId: TESTER_ID },
        }),
      },
      $transaction: vi.fn().mockImplementation(async (cb: (tx: unknown) => unknown) =>
        cb({
          improvementRecord: {
            updateMany: vi.fn().mockResolvedValue({ count: 0 }),
          },
        }),
      ),
    } as unknown as PrismaService;

    const service = new ValidationService(prisma, new UsersService(prisma));
    await expect(
      service.retestImprovement(IMPROVEMENT_ID, TESTER_ID, { retestNote: 'Concurrent retest' }),
    ).rejects.toBeInstanceOf(ConflictException);

    const p2002Prisma = {
      testSubmission: {
        findUnique: vi.fn().mockResolvedValue({
          id: SUBMISSION_ID,
          campaignId: CAMPAIGN_ID,
          testerId: TESTER_ID,
          status: 'SUBMITTED',
          campaign: {
            id: CAMPAIGN_ID,
            projectId: PROJECT_ID,
            creatorId: OWNER_ID,
            project: { id: PROJECT_ID, name: 'Alpha', members: [{ userId: OWNER_ID, role: 'OWNER' }] },
          },
          mission: { id: MISSION_ID, title: 'M1' },
        }),
      },
      $transaction: vi.fn().mockRejectedValue({ code: 'P2002' }),
    } as unknown as PrismaService;

    const p2002Service = new ValidationService(p2002Prisma, new UsersService(p2002Prisma));
    await expect(
      p2002Service.reviewSubmission(SUBMISSION_ID, OWNER_ID, { status: 'HELPFUL' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('SEC-14: clamps listCampaigns take and getLeaderboard take bounds server-side', async () => {
    const campaignFindMany = vi.fn().mockResolvedValue([]);
    const campaignCount = vi.fn().mockResolvedValue(0);
    const repFindMany = vi.fn().mockResolvedValue([]);
    const prisma = {
      testCampaign: { findMany: campaignFindMany, count: campaignCount },
      reputationEvent: { findMany: repFindMany },
    } as unknown as PrismaService;

    const service = new ValidationService(prisma, new UsersService(prisma));
    const listRes = await service.listCampaigns({ page: 1, limit: 250, mine: false });
    expect(listRes.limit).toBe(50);
    expect(campaignFindMany).toHaveBeenCalledWith(expect.objectContaining({ take: 50 }));

    await service.getLeaderboard(999);
    expect(repFindMany).toHaveBeenCalledWith(expect.objectContaining({ take: 2000 }));
  });
});
