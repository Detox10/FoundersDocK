import { ConflictException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CohortsService } from '../cohorts/cohorts.service';
import { MessagingService } from '../messaging/messaging.service';
import type { NotificationsService } from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../projects/projects.service';
import { UsersService } from '../users/users.service';
import { ValidationService } from '../validation/validation.service';

describe('SEC-13: Cross-Account IDOR & Anti-Sybil Reputation Controls', () => {
  const USER_A = '11111111-1111-4111-8111-111111111111';
  const USER_B = '22222222-2222-4222-8222-222222222222';
  const PROJECT_A = '44444444-4444-4444-8444-444444444444';
  const TASK_A = '55555555-5555-4555-8555-555555555555';
  const CAMPAIGN_A = '66666666-6666-4666-8666-666666666666';
  const MISSION_A = '77777777-7777-4777-8777-777777777777';
  const SUBMISSION_ID = '88888888-8888-4888-8888-888888888888';
  const COHORT_A = '99999999-9999-4999-8999-999999999999';

  it('blocks User B from modifying User A project tasks, reading private project, or adding members (403 IDOR)', async () => {
    const prisma = {
      project: {
        findUnique: vi.fn().mockResolvedValue({
          id: PROJECT_A,
          isPrivate: true,
          members: [{ userId: USER_A, role: 'OWNER', user: { id: USER_A, profile: null } }],
          tasks: [],
          milestones: [],
        }),
      },
      projectMember: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      task: {
        update: vi.fn(),
      },
    } as unknown as PrismaService;

    const projects = new ProjectsService(prisma);

    await expect(
      projects.updateTask(PROJECT_A, TASK_A, USER_B, { status: 'DONE' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.task.update).not.toHaveBeenCalled();

    await expect(
      projects.addMember(PROJECT_A, USER_B, { userId: USER_B, role: 'MAINTAINER' }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    await expect(projects.getProjectById(PROJECT_A, USER_B)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('blocks User B from reading or sending messages inside User A & C private conversation (403 IDOR)', async () => {
    const prisma = {
      conversation: { findUnique: vi.fn().mockResolvedValue({ id: 'conv-ac' }) },
      conversationMember: { findUnique: vi.fn().mockResolvedValue(null) },
      message: { create: vi.fn(), findMany: vi.fn() },
    } as unknown as PrismaService;
    const notifications = { createNotification: vi.fn() } as unknown as NotificationsService;

    const messaging = new MessagingService(prisma, notifications);

    await expect(
      messaging.listMessages('conv-ac', USER_B, { page: 1, limit: 20 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      messaging.sendMessage('conv-ac', USER_B, { body: 'Unauthorized eavesdrop' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.message.findMany).not.toHaveBeenCalled();
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it('blocks User B from reviewing/marking helpful submissions on User A campaign (403 IDOR)', async () => {
    const prisma = {
      testSubmission: {
        findUnique: vi.fn().mockResolvedValue({
          id: SUBMISSION_ID,
          campaignId: CAMPAIGN_A,
          testerId: '33333333-3333-4333-8333-333333333333',
          status: 'SUBMITTED',
          campaign: {
            id: CAMPAIGN_A,
            projectId: PROJECT_A,
            creatorId: USER_A,
            project: {
              id: PROJECT_A,
              name: 'Project A',
              members: [{ userId: USER_A, role: 'OWNER' }],
            },
          },
          mission: { id: MISSION_A, title: 'Signup Flow' },
        }),
      },
    } as unknown as PrismaService;

    const validation = new ValidationService(prisma, new UsersService(prisma));

    await expect(
      validation.reviewSubmission(SUBMISSION_ID, USER_B, { status: 'HELPFUL' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks User B from enrolling User A project into a cohort (403) and hides owner inviteCode from non-owners', async () => {
    const prisma = {
      cohort: {
        findUnique: vi.fn().mockResolvedValue({
          id: COHORT_A,
          slug: 'spring-cohort',
          name: 'Spring Cohort',
          organization: 'E-Cell',
          description: 'Validation sprint',
          inviteCode: 'FDK-SECRET',
          ownerId: USER_A,
          createdAt: new Date(),
          projects: [],
        }),
      },
      project: {
        findUnique: vi.fn().mockResolvedValue({
          id: PROJECT_A,
          members: [{ userId: USER_A, role: 'OWNER' }],
        }),
      },
      cohortProject: {
        create: vi.fn(),
      },
    } as unknown as PrismaService;

    const cohorts = new CohortsService(prisma);

    await expect(
      cohorts.joinCohort(USER_B, { inviteCode: 'FDK-SECRET', projectId: PROJECT_A }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.cohortProject.create).not.toHaveBeenCalled();

    const publicView = await cohorts.getCohortBySlug('spring-cohort', USER_B);
    expect('inviteCode' in publicView && publicView.inviteCode).toBeFalsy();
  });

  it('rejects normalized duplicate feedback submitted by the same user within campaign/24h (409 Conflict)', async () => {
    const prisma = {
      testCampaign: {
        findUnique: vi.fn().mockResolvedValue({
          id: CAMPAIGN_A,
          title: 'Sprint A',
          status: 'PUBLISHED',
          creatorId: USER_A,
          project: { id: PROJECT_A, members: [{ userId: USER_A, role: 'OWNER' }] },
        }),
      },
      testMission: {
        findUnique: vi.fn().mockResolvedValue({ id: MISSION_A, campaignId: CAMPAIGN_A }),
      },
      testSubmission: {
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([
          { id: 'prev-1', findings: 'Checkout button overflows on 375px screen.' },
        ]),
        create: vi.fn(),
      },
    } as unknown as PrismaService;

    const validation = new ValidationService(prisma, new UsersService(prisma));

    await expect(
      validation.submitFindings(CAMPAIGN_A, USER_B, {
        missionId: MISSION_A,
        findings: '  checkout   button overflows on 375px screen. ',
        severity: 'MEDIUM',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.testSubmission.create).not.toHaveBeenCalled();
  });

  it('dampens A<->B reciprocal reputation rings (7d window -> 0 Rep + AuditLog) and enforces 100 Rep/24h velocity cap', async () => {
    const auditCreates: Array<{ action: string }> = [];
    const repCreates: Array<{ points: number; userId: string }> = [];

    const reciprocalTx = {
      testSubmission: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUnique: vi.fn().mockResolvedValue({ id: SUBMISSION_ID, status: 'HELPFUL' }),
      },
      reputationEvent: {
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn().mockResolvedValue({ id: 'reciprocal-prior-event' }),
        aggregate: vi.fn().mockResolvedValue({ _sum: { points: 0 } }),
        create: vi.fn(async ({ data }: { data: { points: number; userId: string } }) => {
          repCreates.push(data);
          return { id: 'rep-0', ...data };
        }),
      },
      user: {
        update: vi.fn().mockResolvedValue({ id: USER_B }),
        findUnique: vi.fn().mockResolvedValue({ id: USER_B, referredByUserId: null, referralRewarded: false }),
      },
      creditLedger: { create: vi.fn() },
      auditLog: {
        create: vi.fn(async ({ data }: { data: { action: string } }) => {
          auditCreates.push(data);
          return data;
        }),
      },
    };

    const reciprocalPrisma = {
      testSubmission: {
        findUnique: vi.fn().mockResolvedValue({
          id: SUBMISSION_ID,
          campaignId: CAMPAIGN_A,
          testerId: USER_B,
          status: 'SUBMITTED',
          campaign: {
            id: CAMPAIGN_A,
            projectId: PROJECT_A,
            creatorId: USER_A,
            project: { id: PROJECT_A, name: 'Proj A', members: [{ userId: USER_A, role: 'OWNER' }] },
          },
          mission: { id: MISSION_A, title: 'M1' },
        }),
      },
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(reciprocalTx)),
    } as unknown as PrismaService;

    const validationRecip = new ValidationService(
      reciprocalPrisma,
      new UsersService(reciprocalPrisma),
    );
    const resRecip = (await validationRecip.reviewSubmission(SUBMISSION_ID, USER_A, {
      status: 'HELPFUL',
    })) as { status: string; reputationAwarded?: number; antiSybilNote?: string };

    expect(resRecip.status).toBe('HELPFUL');
    expect(resRecip.reputationAwarded).toBe(0);
    expect(resRecip.antiSybilNote).toContain('Reciprocal');
    expect(repCreates[0]?.points).toBe(0);
    expect(auditCreates).toContainEqual(
      expect.objectContaining({ action: 'REPUTATION_ANTI_SYBIL_ZEROED' }),
    );

    // 24h velocity cap check: already earned 100 Rep in last 24h -> next verification awards 0 Rep
    const velocityRepCreates: Array<{ points: number }> = [];
    const velocityTx = {
      ...reciprocalTx,
      reputationEvent: {
        findUnique: vi.fn().mockResolvedValue(null),
        findFirst: vi.fn().mockResolvedValue(null),
        aggregate: vi.fn().mockResolvedValue({ _sum: { points: 100 } }),
        create: vi.fn(async ({ data }: { data: { points: number } }) => {
          velocityRepCreates.push(data);
          return { id: 'rep-cap', ...data };
        }),
      },
    };
    const velocityPrisma = {
      ...reciprocalPrisma,
      $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(velocityTx)),
    } as unknown as PrismaService;

    const validationVel = new ValidationService(
      velocityPrisma,
      new UsersService(velocityPrisma),
    );
    const resCap = (await validationVel.reviewSubmission(SUBMISSION_ID, USER_A, {
      status: 'HELPFUL',
    })) as { reputationAwarded?: number; antiSybilNote?: string };

    expect(resCap.reputationAwarded).toBe(0);
    expect(resCap.antiSybilNote).toContain('100 Rep');
    expect(velocityRepCreates[0]?.points).toBe(0);
  });
});
