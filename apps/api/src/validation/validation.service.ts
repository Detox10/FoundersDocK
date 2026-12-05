import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateImprovementInput,
  CreateTestCampaignInput,
  CreateTestMissionInput,
  CreateTestSubmissionInput,
  ListValidationCampaignsQuery,
  RetestImprovementInput,
  ReviewTestSubmissionInput,
} from '@innovanta/validators';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';

const PUBLIC_USER_SELECT = {
  id: true,
  profile: {
    select: {
      displayName: true,
      username: true,
    },
  },
} as const;

@Injectable()
export class ValidationService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(UsersService) private readonly usersService: UsersService,
  ) {}

  async listCampaigns(query: ListValidationCampaignsQuery, viewerId?: string) {
    const skip = (query.page - 1) * query.limit;

    if (query.mine && !viewerId) {
      return { items: [], page: query.page, limit: query.limit, total: 0 };
    }

    const searchFilter = query.q
      ? {
          OR: [
            { title: { contains: query.q, mode: 'insensitive' as const } },
            { summary: { contains: query.q, mode: 'insensitive' as const } },
            { project: { name: { contains: query.q, mode: 'insensitive' as const } } },
          ],
        }
      : {};

    const where = query.mine
      ? {
          ...searchFilter,
          OR: [
            { creatorId: viewerId },
            {
              project: {
                members: {
                  some: {
                    userId: viewerId,
                    role: { in: ['OWNER' as const, 'MAINTAINER' as const] },
                  },
                },
              },
            },
          ],
        }
      : {
          ...searchFilter,
          status: 'PUBLISHED' as const,
          project: viewerId
            ? {
                OR: [
                  { isPrivate: false },
                  { members: { some: { userId: viewerId } } },
                ],
              }
            : { isPrivate: false },
        };

    const [items, total] = await Promise.all([
      this.prisma.testCampaign.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: query.limit,
        include: {
          project: {
            select: {
              id: true,
              name: true,
              slug: true,
              stage: true,
              isPrivate: true,
            },
          },
          creator: { select: PUBLIC_USER_SELECT },
          _count: {
            select: {
              missions: true,
              submissions: true,
              improvements: true,
            },
          },
        },
      }),
      this.prisma.testCampaign.count({ where }),
    ]);

    return { items, page: query.page, limit: query.limit, total };
  }

  async getCampaignById(campaignId: string, viewerId?: string) {
    const campaign = await this.prisma.testCampaign.findUnique({
      where: { id: campaignId },
      include: {
        project: {
          select: {
            id: true,
            name: true,
            slug: true,
            stage: true,
            isPrivate: true,
            members: {
              select: { userId: true, role: true },
            },
          },
        },
        creator: { select: PUBLIC_USER_SELECT },
        missions: {
          orderBy: [{ orderIndex: 'asc' }, { createdAt: 'asc' }],
        },
        submissions: {
          orderBy: { createdAt: 'desc' },
          include: {
            tester: { select: PUBLIC_USER_SELECT },
            mission: { select: { id: true, title: true } },
          },
        },
        improvements: {
          orderBy: { shippedAt: 'desc' },
          include: {
            author: { select: PUBLIC_USER_SELECT },
            retestedBy: { select: PUBLIC_USER_SELECT },
            submission: {
              select: {
                id: true,
                findings: true,
                tester: { select: PUBLIC_USER_SELECT },
              },
            },
          },
        },
        _count: {
          select: {
            missions: true,
            submissions: true,
            improvements: true,
          },
        },
      },
    });

    if (!campaign) {
      throw new NotFoundException({
        code: 'CAMPAIGN_NOT_FOUND',
        message: 'Validation campaign not found.',
      });
    }

    const viewerCanManage = Boolean(
      viewerId &&
        (campaign.creatorId === viewerId ||
          campaign.project.members.some(
            (m) => m.userId === viewerId && (m.role === 'OWNER' || m.role === 'MAINTAINER'),
          )),
    );
    const isProjectMember = Boolean(
      viewerId && campaign.project.members.some((m) => m.userId === viewerId),
    );

    if (campaign.status === 'DRAFT' && !viewerCanManage) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Draft validation campaigns are visible only to project managers.',
      });
    }

    if (campaign.project.isPrivate && !isProjectMember) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'This campaign belongs to a private project.',
      });
    }

    const { members: _members, ...publicProject } = campaign.project;
    return {
      ...campaign,
      project: publicProject,
      viewerCanManage,
    };
  }

  async createCampaign(actorId: string, input: CreateTestCampaignInput) {
    await this.requireProjectManager(input.projectId, actorId);

    return this.prisma.testCampaign.create({
      data: {
        projectId: input.projectId,
        creatorId: actorId,
        title: input.title,
        summary: input.summary,
        targetUrl: input.targetUrl === '' ? null : input.targetUrl,
        status: 'DRAFT',
        ...(input.missions.length > 0
          ? {
              missions: {
                create: input.missions.map((mission, idx) => ({
                  title: mission.title,
                  instructions: mission.instructions,
                  expectedOutcome: mission.expectedOutcome,
                  orderIndex: mission.orderIndex || idx,
                })),
              },
            }
          : {}),
      },
      include: {
        missions: { orderBy: { orderIndex: 'asc' } },
      },
    });
  }

  async addMission(campaignId: string, actorId: string, input: CreateTestMissionInput) {
    const campaign = await this.requireCampaignManager(campaignId, actorId);
    if (campaign.status === 'CLOSED') {
      throw new BadRequestException({
        code: 'CAMPAIGN_CLOSED',
        message: 'Cannot add missions to a closed campaign.',
      });
    }

    return this.prisma.testMission.create({
      data: {
        campaignId,
        title: input.title,
        instructions: input.instructions,
        expectedOutcome: input.expectedOutcome,
        orderIndex: input.orderIndex,
      },
    });
  }

  async publishCampaign(campaignId: string, actorId: string) {
    const campaign = await this.requireCampaignManager(campaignId, actorId);
    if (campaign.status === 'CLOSED') {
      throw new BadRequestException({
        code: 'CAMPAIGN_CLOSED',
        message: 'Closed campaigns cannot be published.',
      });
    }

    const missionCount = await this.prisma.testMission.count({ where: { campaignId } });
    if (missionCount < 1) {
      throw new BadRequestException({
        code: 'MISSIONS_REQUIRED',
        message: 'Add at least one test mission before publishing this campaign.',
      });
    }

    return this.prisma.testCampaign.update({
      where: { id: campaignId },
      data: {
        status: 'PUBLISHED',
        publishedAt: campaign.publishedAt ?? new Date(),
      },
    });
  }

  async closeCampaign(campaignId: string, actorId: string) {
    await this.requireCampaignManager(campaignId, actorId);
    return this.prisma.testCampaign.update({
      where: { id: campaignId },
      data: {
        status: 'CLOSED',
        closedAt: new Date(),
      },
    });
  }

  async submitFindings(campaignId: string, testerId: string, input: CreateTestSubmissionInput) {
    const campaign = await this.prisma.testCampaign.findUnique({
      where: { id: campaignId },
      include: {
        project: {
          select: {
            id: true,
            members: { select: { userId: true, role: true } },
          },
        },
      },
    });

    if (!campaign) {
      throw new NotFoundException({
        code: 'CAMPAIGN_NOT_FOUND',
        message: 'Validation campaign not found.',
      });
    }

    if (campaign.status !== 'PUBLISHED') {
      throw new BadRequestException({
        code: 'CAMPAIGN_NOT_PUBLISHED',
        message: 'Submissions are only accepted while a campaign is published.',
      });
    }

    const isProjectManager =
      campaign.creatorId === testerId ||
      campaign.project.members.some(
        (m) => m.userId === testerId && (m.role === 'OWNER' || m.role === 'MAINTAINER'),
      );
    if (isProjectManager) {
      throw new ForbiddenException({
        code: 'SELF_TEST_FORBIDDEN',
        message: 'Campaign creators and project maintainers cannot submit findings for their own campaign.',
      });
    }

    const mission = await this.prisma.testMission.findUnique({
      where: { id: input.missionId },
      select: { id: true, campaignId: true },
    });
    if (!mission || mission.campaignId !== campaignId) {
      throw new BadRequestException({
        code: 'MISSION_NOT_IN_CAMPAIGN',
        message: 'The selected mission does not belong to this campaign.',
      });
    }

    const existing = await this.prisma.testSubmission.findUnique({
      where: {
        missionId_testerId: {
          missionId: input.missionId,
          testerId,
        },
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException({
        code: 'DUPLICATE_MISSION_SUBMISSION',
        message: 'You have already submitted findings for this mission.',
      });
    }

    try {
      return await this.prisma.testSubmission.create({
        data: {
          campaignId,
          missionId: input.missionId,
          testerId,
          findings: input.findings,
          severity: input.severity,
          evidenceUrl: input.evidenceUrl === '' ? null : input.evidenceUrl,
          status: 'SUBMITTED',
        },
      });
    } catch (err) {
      if (this.isUniqueConstraintError(err)) {
        throw new ConflictException({
          code: 'DUPLICATE_MISSION_SUBMISSION',
          message: 'You have already submitted findings for this mission.',
        });
      }
      throw err;
    }
  }

  async reviewSubmission(submissionId: string, actorId: string, input: ReviewTestSubmissionInput) {
    const submission = await this.prisma.testSubmission.findUnique({
      where: { id: submissionId },
      include: {
        campaign: {
          include: {
            project: {
              select: {
                id: true,
                name: true,
                members: { select: { userId: true, role: true } },
              },
            },
          },
        },
        mission: { select: { id: true, title: true } },
      },
    });

    if (!submission) {
      throw new NotFoundException({
        code: 'SUBMISSION_NOT_FOUND',
        message: 'Test submission not found.',
      });
    }

    const isManager =
      submission.campaign.creatorId === actorId ||
      submission.campaign.project.members.some(
        (m) => m.userId === actorId && (m.role === 'OWNER' || m.role === 'MAINTAINER'),
      );
    if (!isManager) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only campaign creators or project maintainers can review submissions.',
      });
    }

    if (submission.testerId === actorId) {
      throw new ForbiddenException({
        code: 'SELF_REVIEW_FORBIDDEN',
        message: 'You cannot review your own test submission.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.testSubmission.update({
        where: { id: submissionId },
        data: {
          status: input.status,
          reviewedById: actorId,
          reviewedAt: new Date(),
          reviewNote: input.reviewNote,
        },
      });

      if (input.status === 'HELPFUL') {
        const existingEvent = await tx.reputationEvent.findUnique({
          where: {
            submissionId_type: {
              submissionId,
              type: 'VERIFIED_FEEDBACK',
            },
          },
          select: { id: true },
        });

        if (!existingEvent) {
          await tx.reputationEvent.create({
            data: {
              userId: submission.testerId,
              projectId: submission.campaign.projectId,
              campaignId: submission.campaignId,
              submissionId,
              type: 'VERIFIED_FEEDBACK',
              points: 10,
              reason: `Verified helpful finding on mission "${submission.mission.title}"`,
              verifiedById: actorId,
            },
          });
        }
      }

      return updated;
    });
  }

  async logImprovement(campaignId: string, actorId: string, input: CreateImprovementInput) {
    const campaign = await this.requireCampaignManager(campaignId, actorId);

    if (input.submissionId) {
      const submission = await this.prisma.testSubmission.findUnique({
        where: { id: input.submissionId },
        select: { id: true, campaignId: true, status: true },
      });
      if (!submission || submission.campaignId !== campaignId) {
        throw new BadRequestException({
          code: 'SUBMISSION_NOT_IN_CAMPAIGN',
          message: 'Linked submission does not belong to this campaign.',
        });
      }
      if (submission.status !== 'HELPFUL') {
        throw new BadRequestException({
          code: 'SUBMISSION_NOT_HELPFUL',
          message: 'Improvements can only link to submissions marked HELPFUL.',
        });
      }
    }

    return this.prisma.improvementRecord.create({
      data: {
        campaignId,
        projectId: campaign.projectId,
        submissionId: input.submissionId,
        authorId: actorId,
        title: input.title,
        description: input.description,
        releaseUrl: input.releaseUrl === '' ? null : input.releaseUrl,
      },
    });
  }

  async retestImprovement(improvementId: string, actorId: string, input: RetestImprovementInput) {
    const improvement = await this.prisma.improvementRecord.findUnique({
      where: { id: improvementId },
      include: {
        campaign: { select: { id: true, creatorId: true } },
        project: {
          select: {
            id: true,
            members: { select: { userId: true, role: true } },
          },
        },
      },
    });

    if (!improvement) {
      throw new NotFoundException({
        code: 'IMPROVEMENT_NOT_FOUND',
        message: 'Improvement record not found.',
      });
    }

    const isProjectManagerOrAuthor =
      improvement.authorId === actorId ||
      improvement.campaign.creatorId === actorId ||
      improvement.project.members.some(
        (m) => m.userId === actorId && (m.role === 'OWNER' || m.role === 'MAINTAINER'),
      );
    if (isProjectManagerOrAuthor) {
      throw new ForbiddenException({
        code: 'SELF_RETEST_FORBIDDEN',
        message: 'Improvement authors and project maintainers cannot retest their own fix.',
      });
    }

    if (improvement.retestedAt || improvement.retestedById) {
      throw new ConflictException({
        code: 'ALREADY_RETESTED',
        message: 'This improvement has already been retested.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.improvementRecord.update({
        where: { id: improvementId },
        data: {
          retestedById: actorId,
          retestedAt: new Date(),
          retestNote: input.retestNote,
        },
      });

      const existingEvent = await tx.reputationEvent.findUnique({
        where: {
          improvementId_type: {
            improvementId,
            type: 'IMPROVEMENT_RETESTED',
          },
        },
        select: { id: true },
      });

      if (!existingEvent) {
        await tx.reputationEvent.create({
          data: {
            userId: actorId,
            projectId: improvement.projectId,
            campaignId: improvement.campaignId,
            improvementId,
            type: 'IMPROVEMENT_RETESTED',
            points: 5,
            reason: `Confirmed retest on shipped improvement "${improvement.title}"`,
            verifiedById: improvement.authorId,
          },
        });
      }

      return updated;
    });
  }

  async getImpactByIdentifier(identifier: string, viewerId?: string) {
    const profile = await this.usersService.getPublicProfile(identifier, viewerId);

    const [events, shippedImprovementsLinkedCount] = await Promise.all([
      this.prisma.reputationEvent.findMany({
        where: { userId: profile.userId },
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          project: { select: { id: true, name: true, slug: true } },
          campaign: { select: { id: true, title: true } },
          submission: {
            select: {
              id: true,
              severity: true,
              status: true,
              mission: { select: { id: true, title: true } },
            },
          },
          improvement: {
            select: {
              id: true,
              title: true,
              shippedAt: true,
            },
          },
          verifiedBy: { select: PUBLIC_USER_SELECT },
        },
      }),
      this.prisma.improvementRecord.count({
        where: {
          submission: { testerId: profile.userId },
        },
      }),
    ]);

    let totalReputationPoints = 0;
    let verifiedFeedbackCount = 0;
    let retestedImprovementsCount = 0;

    for (const ev of events) {
      totalReputationPoints += ev.points;
      if (ev.type === 'VERIFIED_FEEDBACK') verifiedFeedbackCount += 1;
      if (ev.type === 'IMPROVEMENT_RETESTED') retestedImprovementsCount += 1;
    }

    return {
      userId: profile.userId,
      username: profile.username ?? null,
      displayName: profile.displayName,
      visibility: profile.visibility,
      totalReputationPoints,
      verifiedFeedbackCount,
      retestedImprovementsCount,
      shippedImprovementsLinkedCount,
      events,
    };
  }

  async getLeaderboard(limitParam?: number) {
    const limit =
      typeof limitParam === 'number' && Number.isFinite(limitParam)
        ? Math.min(10, Math.max(1, Math.trunc(limitParam)))
        : 5;

    const events = await this.prisma.reputationEvent.findMany({
      where: {
        user: {
          profile: {
            is: {
              visibility: 'PUBLIC',
            },
          },
        },
      },
      select: {
        userId: true,
        type: true,
        points: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            isActive: true,
            deletedAt: true,
            profile: {
              select: {
                displayName: true,
                username: true,
                headline: true,
                visibility: true,
              },
            },
          },
        },
      },
    });

    const grouped = new Map<
      string,
      {
        userId: string;
        displayName: string;
        username: string | null;
        headline: string | null;
        totalReputationPoints: number;
        verifiedFeedbackCount: number;
        retestedImprovementsCount: number;
        latestAwardedAt: number;
      }
    >();

    for (const ev of events) {
      if (ev.user && 'isActive' in ev.user && ev.user.isActive === false) continue;
      if (ev.user && 'deletedAt' in ev.user && ev.user.deletedAt) continue;
      const prof = ev.user?.profile;
      if (!prof || prof.visibility !== 'PUBLIC') continue;

      const evTime = ev.createdAt ? new Date(ev.createdAt).getTime() : 0;
      const existing = grouped.get(ev.userId) ?? {
        userId: ev.userId,
        displayName: prof.displayName,
        username: prof.username ?? null,
        headline: prof.headline ?? null,
        totalReputationPoints: 0,
        verifiedFeedbackCount: 0,
        retestedImprovementsCount: 0,
        latestAwardedAt: 0,
      };
      existing.totalReputationPoints += ev.points;
      if (ev.type === 'VERIFIED_FEEDBACK') existing.verifiedFeedbackCount += 1;
      if (ev.type === 'IMPROVEMENT_RETESTED') existing.retestedImprovementsCount += 1;
      if (evTime > existing.latestAwardedAt) existing.latestAwardedAt = evTime;
      grouped.set(ev.userId, existing);
    }

    const items = Array.from(grouped.values())
      .sort((a, b) => {
        if (b.totalReputationPoints !== a.totalReputationPoints) {
          return b.totalReputationPoints - a.totalReputationPoints;
        }
        if (b.latestAwardedAt !== a.latestAwardedAt) {
          return b.latestAwardedAt - a.latestAwardedAt;
        }
        if (b.verifiedFeedbackCount !== a.verifiedFeedbackCount) {
          return b.verifiedFeedbackCount - a.verifiedFeedbackCount;
        }
        if (b.retestedImprovementsCount !== a.retestedImprovementsCount) {
          return b.retestedImprovementsCount - a.retestedImprovementsCount;
        }
        return a.displayName.localeCompare(b.displayName);
      })
      .slice(0, limit)
      .map(({ latestAwardedAt: _latestAwardedAt, ...entry }) => entry);

    return { items, limit };
  }

  private async requireProjectManager(projectId: string, userId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    if (!project) {
      throw new NotFoundException({ code: 'PROJECT_NOT_FOUND', message: 'Project not found.' });
    }

    const membership = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
      select: { id: true, role: true },
    });
    if (!membership || (membership.role !== 'OWNER' && membership.role !== 'MAINTAINER')) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only project owners or maintainers can manage validation campaigns.',
      });
    }
    return membership;
  }

  private async requireCampaignManager(campaignId: string, userId: string) {
    const campaign = await this.prisma.testCampaign.findUnique({
      where: { id: campaignId },
      include: {
        project: {
          select: {
            id: true,
            members: { select: { userId: true, role: true } },
          },
        },
      },
    });
    if (!campaign) {
      throw new NotFoundException({
        code: 'CAMPAIGN_NOT_FOUND',
        message: 'Validation campaign not found.',
      });
    }

    const isManager =
      campaign.creatorId === userId ||
      campaign.project.members.some(
        (m) => m.userId === userId && (m.role === 'OWNER' || m.role === 'MAINTAINER'),
      );
    if (!isManager) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only campaign creators or project maintainers can modify this campaign.',
      });
    }
    return campaign;
  }

  private isUniqueConstraintError(err: unknown): boolean {
    return (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: unknown }).code === 'P2002'
    );
  }
}
