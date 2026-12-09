import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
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
import { EmailService } from '../notifications/email.service';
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

const SEVERITY_RANK: Record<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL', number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

type TriageSeverityTier = 'BLOCKER' | 'MAJOR' | 'MINOR' | 'PRAISE';

const TRIAGE_SEVERITY_MAP: Record<
  'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
  { tier: TriageSeverityTier; weight: number }
> = {
  CRITICAL: { tier: 'BLOCKER', weight: 100 },
  HIGH: { tier: 'MAJOR', weight: 60 },
  MEDIUM: { tier: 'MINOR', weight: 25 },
  LOW: { tier: 'PRAISE', weight: 5 },
};

const TRIAGE_STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'that',
  'with',
  'this',
  'from',
  'into',
  'have',
  'been',
  'when',
  'your',
  'they',
  'will',
  'would',
  'there',
  'their',
  'about',
  'page',
  'button',
  'click',
  'after',
  'before',
  'while',
  'should',
  'could',
  'only',
  'still',
  'shows',
]);

function tokenizeTriageText(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !TRIAGE_STOPWORDS.has(w));
  return new Set(words);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export function computeReadinessScore(input: {
  totalMissions: number;
  coveredMissions: number;
  helpfulTotal: number;
  resolvedHelpfulCount: number;
  shippedFixes: number;
  verifiedRetests: number;
}): number {
  const coverageScore =
    input.totalMissions > 0 ? (input.coveredMissions / input.totalMissions) * 40 : 0;
  const resolutionScore =
    input.helpfulTotal > 0
      ? (input.resolvedHelpfulCount / input.helpfulTotal) * 35
      : input.shippedFixes > 0
        ? 20
        : 0;
  const retestScore =
    input.shippedFixes > 0 ? (input.verifiedRetests / input.shippedFixes) * 25 : 0;
  return Math.max(0, Math.min(100, Math.round(coverageScore + resolutionScore + retestScore)));
}

function computeProofFingerprint(input: {
  campaignId: string;
  projectId: string;
  readinessScore: number;
  helpfulCount: number;
  shippedFixes: number;
  verifiedRetests: number;
  uniqueTesters: number;
}): string {
  const configuredSecret = process.env.SESSION_SECRET?.trim();
  if (!configuredSecret && process.env.NODE_ENV === 'production') {
    throw new InternalServerErrorException('SESSION_SECRET is not configured.');
  }
  const secret = configuredSecret || 'dev-local-fallback-proof-secret';
  const canonical = [
    input.campaignId,
    input.projectId,
    input.readinessScore,
    input.helpfulCount,
    input.shippedFixes,
    input.verifiedRetests,
    input.uniqueTesters,
  ].join('|');
  const hex = createHmac('sha256', secret)
    .update(canonical)
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();
  return `FDK-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

export function escapeXml(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function utcMondayMs(date: Date): number {
  const utc = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const day = new Date(utc).getUTCDay();
  const offsetDays = (day + 6) % 7;
  return utc - offsetDays * 86_400_000;
}

export function computeActiveWeeksStreak(
  dates: ReadonlyArray<Date>,
  now: Date = new Date(),
): number {
  const weekMs = 604_800_000;
  const activeWeeks = new Set<number>();
  for (const d of dates) {
    if (!Number.isNaN(d.getTime())) {
      activeWeeks.add(utcMondayMs(d));
    }
  }

  const currentWeek = utcMondayMs(now);
  const lastWeek = currentWeek - weekMs;
  let cursor = activeWeeks.has(currentWeek)
    ? currentWeek
    : activeWeeks.has(lastWeek)
      ? lastWeek
      : null;

  if (cursor === null) {
    return 0;
  }

  let streak = 0;
  while (activeWeeks.has(cursor)) {
    streak += 1;
    cursor -= weekMs;
  }
  return streak;
}

export function buildValidationBadgeSvg(valueText: string, found = true): string {
  const safeLabel = 'FoundersDocK';
  const safeValue = escapeXml(valueText.slice(0, 64));
  const leftW = 104;
  const rightW = Math.max(124, Math.ceil(valueText.length * 7.1 + 24));
  const totalW = leftW + rightW;
  const height = 28;
  const rightBg = found ? '#C8F352' : '#E5E7EB';
  const rightTextColor = '#111318';
  const titleText = escapeXml(`${safeLabel} | ${valueText}`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${height}" viewBox="0 0 ${totalW} ${height}" role="img" aria-label="${titleText}">
  <title>${titleText}</title>
  <clipPath id="fdk-badge-clip">
    <rect width="${totalW}" height="${height}" rx="8" />
  </clipPath>
  <g clip-path="url(#fdk-badge-clip)">
    <rect width="${leftW}" height="${height}" fill="#111318" />
    <rect x="${leftW}" width="${rightW}" height="${height}" fill="${rightBg}" />
    <circle cx="14" cy="14" r="3.5" fill="#C8F352" />
    <text x="24" y="18" fill="#FFFFFF" font-family="ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="11.5" font-weight="700">${safeLabel}</text>
    <text x="${leftW + 12}" y="18" fill="${rightTextColor}" font-family="ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="11.5" font-weight="700">${safeValue}</text>
  </g>
</svg>`;
}

@Injectable()
export class ValidationService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(UsersService) private readonly usersService: UsersService,
    @Optional() @Inject(EmailService) private readonly emailService?: EmailService,
  ) {}

  async getCredits(userId: string) {
    const [user, referralCount, ledger] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { creditBalance: true },
      }),
      typeof this.prisma.creditLedger.count === 'function'
        ? this.prisma.creditLedger.count({
            where: { userId, reason: 'REFERRAL_VERIFIED_TESTER' },
          })
        : Promise.resolve(0),
      this.prisma.creditLedger.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 20,
      }),
    ]);

    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'User account not found.',
      });
    }

    return {
      balance: user.creditBalance,
      referralCount,
      ledger,
    };
  }

  async listCampaigns(query: ListValidationCampaignsQuery, viewerId?: string) {
    const limit = Math.min(50, Math.max(1, Math.trunc(query.limit ?? 20)));
    const skip = (query.page - 1) * limit;

    if (query.mine && !viewerId) {
      return { items: [], page: query.page, limit, total: 0 };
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
        take: limit,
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

    return { items, page: query.page, limit, total };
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

    return this.prisma.$transaction(async (tx) => {
      const debit = await tx.user.updateMany({
        where: { id: actorId, creditBalance: { gte: 1 } },
        data: { creditBalance: { decrement: 1 } },
      });
      if (debit.count === 0) {
        throw new BadRequestException({
          code: 'INSUFFICIENT_CREDITS',
          message:
            'You need 1 credit to launch a sprint. Earn credits by submitting a helpful finding or verifying a fix.',
        });
      }

      const created = await tx.testCampaign.create({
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

      await tx.creditLedger.create({
        data: {
          userId: actorId,
          delta: -1,
          reason: 'CAMPAIGN_LAUNCH',
          referenceType: 'TestCampaign',
          referenceId: created.id,
        },
      });

      return created;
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

    const normalizedFindings = this.normalizeFeedbackText(input.findings);
    if (normalizedFindings && typeof this.prisma.testSubmission?.findMany === 'function') {
      const recentCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const recentSubmissions = await this.prisma.testSubmission.findMany({
        where: {
          testerId,
          OR: [{ campaignId }, { createdAt: { gte: recentCutoff } }],
        },
        select: { id: true, findings: true },
        take: 50,
      });
      if (
        Array.isArray(recentSubmissions) &&
        recentSubmissions.some((s) => this.normalizeFeedbackText(s.findings) === normalizedFindings)
      ) {
        throw new ConflictException({
          code: 'DUPLICATE_FEEDBACK_TEXT',
          message: 'Duplicate feedback is blocked within the same campaign or a 24-hour window.',
        });
      }
    }

    try {
      const submission = await this.prisma.testSubmission.create({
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

      void this.notifyOptInEmail(campaign.creatorId, {
        subject: `New ${input.severity} finding on "${campaign.title}"`,
        heading: 'A tester submitted new findings',
        bodyLines: [
          `Sprint: ${campaign.title} (Severity: ${input.severity})`,
          `Summary: ${input.findings.slice(0, 180)}`,
        ],
        ctaLabel: 'Review Findings',
        ctaPath: `/validate?campaignId=${encodeURIComponent(campaignId)}`,
      });

      return submission;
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

    let awardedHelpfulCredit = false;
    let result;
    try {
      result = await this.prisma.$transaction(async (tx) => {
        let updated;
        if (
          input.status === 'HELPFUL' &&
          submission.status !== 'HELPFUL' &&
          typeof tx.testSubmission.updateMany === 'function'
        ) {
          const claimed = await tx.testSubmission.updateMany({
            where: {
              id: submissionId,
              status: { not: 'HELPFUL' },
            },
            data: {
              status: input.status,
              reviewedById: actorId,
              reviewedAt: new Date(),
              reviewNote: input.reviewNote,
            },
          });
          if (claimed.count !== 1) {
            throw new ConflictException({
              code: 'SUBMISSION_ALREADY_REVIEWED',
              message: 'This submission has already been marked helpful.',
            });
          }
          updated =
            typeof tx.testSubmission.findUnique === 'function'
              ? await tx.testSubmission.findUnique({ where: { id: submissionId } })
              : { id: submissionId, status: input.status };
        } else {
          updated = await tx.testSubmission.update({
            where: { id: submissionId },
            data: {
              status: input.status,
              reviewedById: actorId,
              reviewedAt: new Date(),
              reviewNote: input.reviewNote,
            },
          });
        }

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
          awardedHelpfulCredit = true;
          const { points: awardedPoints, antiSybilNote } = await this.resolveSafeReputationPoints(
            tx,
            {
              recipientId: submission.testerId,
              verifierId: actorId,
              basePoints: 10,
              referenceId: submissionId,
              referenceType: 'TestSubmission',
            },
          );
          await tx.reputationEvent.create({
            data: {
              userId: submission.testerId,
              projectId: submission.campaign.projectId,
              campaignId: submission.campaignId,
              submissionId,
              type: 'VERIFIED_FEEDBACK',
              points: awardedPoints,
              reason: antiSybilNote
                ? `Verified helpful finding on mission "${submission.mission.title}" (${antiSybilNote})`
                : `Verified helpful finding on mission "${submission.mission.title}"`,
              verifiedById: actorId,
            },
          });

          if (antiSybilNote && updated && typeof updated === 'object') {
            Object.assign(updated, { reputationAwarded: awardedPoints, antiSybilNote });
          }

          await tx.user.update({
            where: { id: submission.testerId },
            data: { creditBalance: { increment: 1 } },
          });

          await tx.creditLedger.create({
            data: {
              userId: submission.testerId,
              delta: 1,
              reason: 'HELPFUL_FINDING',
              referenceType: 'TestSubmission',
              referenceId: submissionId,
            },
          });

          const testerAccount =
            typeof tx.user.findUnique === 'function'
              ? await tx.user.findUnique({
                  where: { id: submission.testerId },
                  select: { id: true, referredByUserId: true, referralRewarded: true },
                })
              : null;

          if (
            testerAccount?.referredByUserId &&
            testerAccount.referredByUserId !== submission.testerId &&
            !testerAccount.referralRewarded &&
            typeof tx.user.updateMany === 'function'
          ) {
            const claimed = await tx.user.updateMany({
              where: {
                id: submission.testerId,
                referralRewarded: false,
                referredByUserId: testerAccount.referredByUserId,
              },
              data: { referralRewarded: true },
            });

            if (claimed.count === 1) {
              const refCredited = await tx.user.updateMany({
                where: {
                  id: testerAccount.referredByUserId,
                  isActive: true,
                  deletedAt: null,
                },
                data: { creditBalance: { increment: 1 } },
              });

              if (refCredited.count === 1) {
                await tx.creditLedger.create({
                  data: {
                    userId: testerAccount.referredByUserId,
                    delta: 1,
                    reason: 'REFERRAL_VERIFIED_TESTER',
                    referenceType: 'User',
                    referenceId: submission.testerId,
                  },
                });
              }
            }
          }
        }
      }

      return updated;
      });
    } catch (err) {
      if (this.isUniqueConstraintError(err)) {
        throw new ConflictException({
          code: 'SUBMISSION_ALREADY_REVIEWED',
          message: 'This submission has already been verified.',
        });
      }
      throw err;
    }

    if (awardedHelpfulCredit) {
      void this.notifyOptInEmail(submission.testerId, {
        subject: 'Your finding was marked Helpful (+10 Rep, +1 Credit)',
        heading: 'Nice catch — +10 Rep and +1 Credit earned!',
        bodyLines: [
          `Your test finding on "${submission.mission.title}" (${submission.campaign.project.name}) was verified helpful.`,
          'You now have an extra Sprint Launch Credit alongside +10 Proof-of-Impact reputation.',
        ],
        ctaLabel: 'View Your Proof Profile',
        ctaPath: '/profile',
      });
    }

    return result;
  }

  async logImprovement(campaignId: string, actorId: string, input: CreateImprovementInput) {
    const campaign = await this.requireCampaignManager(campaignId, actorId);
    let linkedTesterId: string | null = null;

    if (input.submissionId) {
      const submission = await this.prisma.testSubmission.findUnique({
        where: { id: input.submissionId },
        select: { id: true, campaignId: true, status: true, testerId: true },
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
      linkedTesterId = submission.testerId;
    }

    const created = await this.prisma.improvementRecord.create({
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

    if (linkedTesterId && linkedTesterId !== actorId) {
      void this.notifyOptInEmail(linkedTesterId, {
        subject: `A founder shipped a fix: "${input.title}" (Retest for +5 Rep & +1 Credit)`,
        heading: 'Your finding inspired a shipped update!',
        bodyLines: [
          `Fix shipped: ${input.title}`,
          input.description.slice(0, 180),
          'Confirm an independent retest in Validation Lab to earn +5 Rep and +1 Credit.',
        ],
        ctaLabel: 'Confirm Retest (+5 Rep)',
        ctaPath: `/validate?campaignId=${encodeURIComponent(campaignId)}`,
      });
    }

    return created;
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

    try {
      return await this.prisma.$transaction(async (tx) => {
        let updated;
        if (typeof tx.improvementRecord.updateMany === 'function') {
          const claimed = await tx.improvementRecord.updateMany({
            where: {
              id: improvementId,
              retestedAt: null,
              retestedById: null,
            },
            data: {
              retestedById: actorId,
              retestedAt: new Date(),
              retestNote: input.retestNote,
            },
          });
          if (claimed.count !== 1) {
            throw new ConflictException({
              code: 'ALREADY_RETESTED',
              message: 'This improvement has already been retested.',
            });
          }
          updated =
            typeof tx.improvementRecord.findUnique === 'function'
              ? await tx.improvementRecord.findUnique({ where: { id: improvementId } })
              : { id: improvementId, retestedById: actorId };
        } else {
          updated = await tx.improvementRecord.update({
            where: { id: improvementId },
            data: {
              retestedById: actorId,
              retestedAt: new Date(),
              retestNote: input.retestNote,
            },
          });
        }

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
        const { points: awardedPoints, antiSybilNote } = await this.resolveSafeReputationPoints(
          tx,
          {
            recipientId: actorId,
            verifierId: improvement.authorId,
            basePoints: 5,
            referenceId: improvementId,
            referenceType: 'ImprovementRecord',
          },
        );
        await tx.reputationEvent.create({
          data: {
            userId: actorId,
            projectId: improvement.projectId,
            campaignId: improvement.campaignId,
            improvementId,
            type: 'IMPROVEMENT_RETESTED',
            points: awardedPoints,
            reason: antiSybilNote
              ? `Confirmed retest on shipped improvement "${improvement.title}" (${antiSybilNote})`
              : `Confirmed retest on shipped improvement "${improvement.title}"`,
            verifiedById: improvement.authorId,
          },
        });

        if (antiSybilNote && updated && typeof updated === 'object') {
          Object.assign(updated, { reputationAwarded: awardedPoints, antiSybilNote });
        }

        await tx.user.update({
          where: { id: actorId },
          data: { creditBalance: { increment: 1 } },
        });

        await tx.creditLedger.create({
          data: {
            userId: actorId,
            delta: 1,
            reason: 'FIX_RETEST',
            referenceType: 'ImprovementRecord',
            referenceId: improvementId,
          },
        });
      }

      return updated;
      });
    } catch (err) {
      if (this.isUniqueConstraintError(err)) {
        throw new ConflictException({
          code: 'ALREADY_RETESTED',
          message: 'This improvement has already been retested.',
        });
      }
      throw err;
    }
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
      orderBy: { createdAt: 'desc' },
      take: 2000,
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

  async getCampaignReport(campaignId: string, viewerId?: string) {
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
        missions: {
          orderBy: [{ orderIndex: 'asc' }, { createdAt: 'asc' }],
          select: { id: true, title: true },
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
            retestedBy: { select: PUBLIC_USER_SELECT },
            submission: {
              select: {
                id: true,
                findings: true,
                severity: true,
                tester: { select: PUBLIC_USER_SELECT },
              },
            },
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

    const totalMissions = campaign.missions.length;
    const coveredMissionIds = new Set(campaign.submissions.map((s) => s.missionId));
    const coveredMissions = Math.min(totalMissions, coveredMissionIds.size);

    const severityBreakdown = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
    for (const sub of campaign.submissions) {
      severityBreakdown[sub.severity] += 1;
    }

    const helpfulSubmissions = campaign.submissions.filter((s) => s.status === 'HELPFUL');
    const linkedHelpfulIds = new Set(
      campaign.improvements
        .map((imp) => imp.submissionId)
        .filter((id): id is string => Boolean(id)),
    );
    const resolvedHelpfulCount = helpfulSubmissions.filter((s) =>
      linkedHelpfulIds.has(s.id),
    ).length;

    const shippedFixes = campaign.improvements.length;
    const verifiedRetests = campaign.improvements.filter((imp) => Boolean(imp.retestedAt)).length;
    const blockerCount = severityBreakdown.HIGH + severityBreakdown.CRITICAL;

    // Deterministic 0-100 Readiness Score: Coverage (40) + Fix Resolution (35) + Independent Retest (25)
    const readinessScore = computeReadinessScore({
      totalMissions,
      coveredMissions,
      helpfulTotal: helpfulSubmissions.length,
      resolvedHelpfulCount,
      shippedFixes,
      verifiedRetests,
    });
    const readinessBand =
      readinessScore >= 75 ? 'Launch Ready' : readinessScore >= 40 ? 'Improving' : 'Early';

    const uniqueTesterIds = new Set<string>();
    for (const sub of campaign.submissions) {
      if (sub.testerId && sub.testerId !== campaign.creatorId) {
        uniqueTesterIds.add(sub.testerId);
      }
    }
    for (const imp of campaign.improvements) {
      if (imp.retestedById && imp.retestedById !== campaign.creatorId) {
        uniqueTesterIds.add(imp.retestedById);
      }
    }
    const uniqueTesters = uniqueTesterIds.size;
    const fingerprint = computeProofFingerprint({
      campaignId: campaign.id,
      projectId: campaign.project.id,
      readinessScore,
      helpfulCount: helpfulSubmissions.length,
      shippedFixes,
      verifiedRetests,
      uniqueTesters,
    });

    const topFindings = [...helpfulSubmissions]
      .sort((a, b) => {
        const diff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
        if (diff !== 0) return diff;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      })
      .slice(0, 10)
      .map((sub) => ({
        id: sub.id,
        severity: sub.severity,
        findings: sub.findings,
        createdAt: sub.createdAt,
        missionTitle: sub.mission?.title ?? null,
        tester: sub.tester,
      }));

    const timeline = campaign.improvements.map((imp) => ({
      id: imp.id,
      title: imp.title,
      description: imp.description,
      releaseUrl: imp.releaseUrl,
      shippedAt: imp.shippedAt,
      retestedAt: imp.retestedAt,
      retestNote: imp.retestNote,
      retestedBy: imp.retestedBy,
      submission: imp.submission
        ? {
            id: imp.submission.id,
            findings: imp.submission.findings,
            severity: imp.submission.severity,
            tester: imp.submission.tester,
          }
        : null,
    }));

    const { members: _members, ...publicProject } = campaign.project;

    return {
      campaign: {
        id: campaign.id,
        title: campaign.title,
        summary: campaign.summary,
        targetUrl: campaign.targetUrl,
        status: campaign.status,
        publishedAt: campaign.publishedAt,
        closedAt: campaign.closedAt,
        createdAt: campaign.createdAt,
      },
      project: publicProject,
      readinessScore,
      readinessBand,
      stats: {
        totalMissions,
        coveredMissions,
        totalSubmissions: campaign.submissions.length,
        helpfulCount: helpfulSubmissions.length,
        blockerCount,
        shippedFixes,
        verifiedRetests,
      },
      severityBreakdown,
      topFindings,
      timeline,
      trustProof: {
        fingerprint,
        uniqueTesters,
        checks: [
          'Self-testing blocked server-side',
          'Self-review blocked server-side',
          'Independent fix retests enforced',
        ],
        issuedAt: new Date().toISOString(),
      },
    };
  }

  async verifyCampaignProof(
    campaignId: string,
    providedFingerprint: string | undefined,
    viewerId?: string,
  ) {
    const report = await this.getCampaignReport(campaignId, viewerId);
    const expected = report.trustProof.fingerprint.toUpperCase();
    const provided = (providedFingerprint ?? '').trim().toUpperCase();

    const expectedBuf = Buffer.from(expected, 'utf8');
    const providedBuf = Buffer.from(provided, 'utf8');
    const valid =
      expectedBuf.length > 0 &&
      providedBuf.length === expectedBuf.length &&
      timingSafeEqual(expectedBuf, providedBuf);

    return {
      valid,
      ...(valid ? { fingerprint: expected } : {}),
      readinessScore: report.readinessScore,
      verifiedRetests: report.stats.verifiedRetests,
      uniqueTesters: report.trustProof.uniqueTesters,
      message: valid
        ? 'Cryptographic integrity verified against live server records.'
        : 'Fingerprint mismatch or snapshot no longer matches current campaign metrics.',
    };
  }

  async getCampaignTriage(campaignId: string, viewerId?: string) {
    const campaign = await this.prisma.testCampaign.findUnique({
      where: { id: campaignId },
      include: {
        project: {
          select: {
            id: true,
            isPrivate: true,
            members: { select: { userId: true, role: true } },
          },
        },
        missions: {
          select: { id: true, title: true },
        },
        submissions: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            missionId: true,
            findings: true,
            severity: true,
            status: true,
            createdAt: true,
            mission: { select: { id: true, title: true } },
          },
        },
        improvements: {
          select: { id: true, submissionId: true, retestedAt: true },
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

    interface TriageCluster {
      missionId: string;
      missionTitle: string | null;
      rawSeverity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
      tier: TriageSeverityTier;
      baseWeight: number;
      tokens: Set<string>;
      title: string;
      reportsCount: number;
      helpfulVotes: number;
      status: 'SUBMITTED' | 'HELPFUL' | 'NEEDS_CLARIFICATION' | 'REJECTED';
      submissionIds: string[];
      latestAt: number;
    }

    const activeSubmissions = campaign.submissions.filter((s) => s.status !== 'REJECTED');
    const clusters: TriageCluster[] = [];

    for (const sub of activeSubmissions) {
      const mapping = TRIAGE_SEVERITY_MAP[sub.severity];
      const tokens = tokenizeTriageText(sub.findings);
      const match = clusters.find(
        (c) =>
          c.missionId === sub.missionId &&
          c.tier === mapping.tier &&
          jaccardSimilarity(c.tokens, tokens) >= 0.4,
      );

      if (match) {
        match.reportsCount += 1;
        if (sub.status === 'HELPFUL') {
          match.helpfulVotes += 1;
          match.status = 'HELPFUL';
        }
        for (const t of tokens) match.tokens.add(t);
        match.submissionIds.push(sub.id);
      } else {
        const cleanTitle =
          sub.findings.trim().length > 96
            ? `${sub.findings.trim().slice(0, 95)}…`
            : sub.findings.trim();
        clusters.push({
          missionId: sub.missionId,
          missionTitle: sub.mission?.title ?? null,
          rawSeverity: sub.severity,
          tier: mapping.tier,
          baseWeight: mapping.weight,
          tokens,
          title: cleanTitle,
          reportsCount: 1,
          helpfulVotes: sub.status === 'HELPFUL' ? 1 : 0,
          status: sub.status,
          submissionIds: [sub.id],
          latestAt: new Date(sub.createdAt).getTime(),
        });
      }
    }

    const linkedImpIds = new Set(
      campaign.improvements.map((i) => i.submissionId).filter((id): id is string => Boolean(id)),
    );

    const ranked = [...clusters].sort((a, b) => {
      const scoreA = a.baseWeight + (a.reportsCount - 1) * 18 + a.helpfulVotes * 15;
      const scoreB = b.baseWeight + (b.reportsCount - 1) * 18 + b.helpfulVotes * 15;
      if (scoreB !== scoreA) return scoreB - scoreA;
      if (b.reportsCount !== a.reportsCount) return b.reportsCount - a.reportsCount;
      return b.latestAt - a.latestAt;
    });

    const missionOpenCounts = new Map<string, { id: string; title: string; count: number }>();
    for (const sub of activeSubmissions) {
      if (linkedImpIds.has(sub.id)) continue;
      const prev = missionOpenCounts.get(sub.missionId) ?? {
        id: sub.missionId,
        title: sub.mission?.title ?? 'Task',
        count: 0,
      };
      prev.count += 1;
      missionOpenCounts.set(sub.missionId, prev);
    }

    const bottleneckMissionEntry =
      Array.from(missionOpenCounts.values()).sort((a, b) => b.count - a.count)[0] ?? null;

    const totalMissions = campaign.missions.length;
    const coveredMissions = Math.min(
      totalMissions,
      new Set(campaign.submissions.map((s) => s.missionId)).size,
    );
    const helpfulSubs = campaign.submissions.filter((s) => s.status === 'HELPFUL');
    const resolvedHelpfulCount = helpfulSubs.filter((s) => linkedImpIds.has(s.id)).length;
    const shippedFixes = campaign.improvements.length;
    const verifiedRetests = campaign.improvements.filter((i) => Boolean(i.retestedAt)).length;

    const currentScore = computeReadinessScore({
      totalMissions,
      coveredMissions,
      helpfulTotal: helpfulSubs.length,
      resolvedHelpfulCount,
      shippedFixes,
      verifiedRetests,
    });

    const topUnfixedClusters = ranked
      .filter((c) => !c.submissionIds.some((id) => linkedImpIds.has(id)))
      .slice(0, 3);
    const additionalFixes = topUnfixedClusters.length;
    const additionalHelpfulResolved = topUnfixedClusters.filter(
      (c) => c.status === 'HELPFUL',
    ).length;
    const additionalPendingHelpful = topUnfixedClusters.filter(
      (c) => c.status !== 'HELPFUL',
    ).length;

    const projectedScore =
      additionalFixes === 0 && shippedFixes === verifiedRetests
        ? currentScore
        : computeReadinessScore({
            totalMissions,
            coveredMissions,
            helpfulTotal: helpfulSubs.length + additionalPendingHelpful,
            resolvedHelpfulCount:
              resolvedHelpfulCount + additionalHelpfulResolved + additionalPendingHelpful,
            shippedFixes: shippedFixes + additionalFixes,
            verifiedRetests: shippedFixes + additionalFixes,
          });

    return {
      engine: 'deterministic-local' as const,
      totalSubmissions: campaign.submissions.length,
      uniqueIssuesCount: clusters.length,
      duplicatesMerged: Math.max(0, activeSubmissions.length - clusters.length),
      bottleneckMission: bottleneckMissionEntry
        ? {
            id: bottleneckMissionEntry.id,
            title: bottleneckMissionEntry.title,
            openFindingsCount: bottleneckMissionEntry.count,
          }
        : null,
      projectedReadinessGain: Math.max(0, projectedScore - currentScore),
      prioritizedFixes: ranked.slice(0, 5).map((cluster) => {
        const isFixed = cluster.submissionIds.some((id) => linkedImpIds.has(id));
        return {
          title: cluster.title,
          severity: cluster.tier,
          rawSeverity: cluster.rawSeverity,
          reportsCount: cluster.reportsCount,
          missionTitle: cluster.missionTitle,
          status: cluster.status,
          recommendedStep: isFixed
            ? 'Confirm independent retest (+5 Rep / +1 Credit)'
            : cluster.status === 'HELPFUL'
              ? 'Ship fix & link finding to unlock +5 Rep retest'
              : 'Verify finding (+10 Rep / +1 Credit) then ship fix',
        };
      }),
    };
  }

  async getBadgeSvgByUsername(rawUsername: string): Promise<{ found: boolean; svg: string }> {
    const cleaned = rawUsername.replace(/\.svg$/i, '').trim().toLowerCase();
    if (!cleaned || !/^[a-z0-9_-]{3,32}$/.test(cleaned)) {
      return { found: false, svg: buildValidationBadgeSvg('Profile Not Found', false) };
    }

    const profile = await this.prisma.profile.findFirst({
      where: {
        username: cleaned,
        visibility: 'PUBLIC',
        user: {
          is: {
            isActive: true,
            deletedAt: null,
            NOT: { email: { endsWith: '@deleted.foundersdock.invalid' } },
          },
        },
      },
      select: {
        userId: true,
        visibility: true,
        user: {
          select: {
            isActive: true,
            deletedAt: true,
          },
        },
      },
    });

    if (
      !profile ||
      profile.visibility !== 'PUBLIC' ||
      (profile.user && 'isActive' in profile.user && profile.user.isActive === false) ||
      Boolean(profile.user && 'deletedAt' in profile.user && profile.user.deletedAt)
    ) {
      return { found: false, svg: buildValidationBadgeSvg('Profile Not Found', false) };
    }

    const events = await this.prisma.reputationEvent.findMany({
      where: { userId: profile.userId },
      select: { type: true, points: true },
    });

    let totalRep = 0;
    let verifiedCount = 0;
    for (const ev of events) {
      totalRep += ev.points;
      if (ev.type === 'VERIFIED_FEEDBACK') verifiedCount += 1;
    }

    return {
      found: true,
      svg: buildValidationBadgeSvg(`${totalRep} Rep · ${verifiedCount} Verified`, true),
    };
  }

  async getCampaignBadgeSvg(campaignId: string): Promise<{ found: boolean; svg: string }> {
    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(campaignId.trim())) {
      return { found: false, svg: buildValidationBadgeSvg('Sprint Not Found', false) };
    }

    try {
      const report = await this.getCampaignReport(campaignId.trim());
      return {
        found: true,
        svg: buildValidationBadgeSvg(
          `Readiness ${report.readinessScore}/100 · ${report.stats.verifiedRetests} Verified`,
          true,
        ),
      };
    } catch {
      return { found: false, svg: buildValidationBadgeSvg('Sprint Not Found', false) };
    }
  }

  async getMomentum(userId: string) {
    const [
      user,
      pendingSubmissions,
      pendingRetestItem,
      pendingRetestsCount,
      mySubmissions,
      myReviews,
      myImprovements,
      myRetests,
      openSprint,
    ] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { creditBalance: true },
      }),
      this.prisma.testSubmission.findMany({
        where: {
          status: 'SUBMITTED',
          testerId: { not: userId },
          campaign: {
            status: 'PUBLISHED',
            OR: [
              { creatorId: userId },
              {
                project: {
                  members: {
                    some: { userId, role: { in: ['OWNER', 'MAINTAINER'] } },
                  },
                },
              },
            ],
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: { id: true, campaignId: true },
      }),
      this.prisma.improvementRecord.findFirst({
        where: {
          retestedAt: null,
          authorId: { not: userId },
          submission: { testerId: userId },
          project: {
            members: {
              none: { userId, role: { in: ['OWNER', 'MAINTAINER'] } },
            },
          },
          campaign: { creatorId: { not: userId } },
        },
        orderBy: { shippedAt: 'desc' },
        select: { id: true, campaignId: true, title: true },
      }),
      this.prisma.improvementRecord.count({
        where: {
          retestedAt: null,
          authorId: { not: userId },
          submission: { testerId: userId },
          project: {
            members: {
              none: { userId, role: { in: ['OWNER', 'MAINTAINER'] } },
            },
          },
          campaign: { creatorId: { not: userId } },
        },
      }),
      this.prisma.testSubmission.findMany({
        where: { testerId: userId },
        select: { createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 120,
      }),
      this.prisma.testSubmission.findMany({
        where: { reviewedById: userId, reviewedAt: { not: null } },
        select: { reviewedAt: true },
        orderBy: { reviewedAt: 'desc' },
        take: 120,
      }),
      this.prisma.improvementRecord.findMany({
        where: { authorId: userId },
        select: { shippedAt: true },
        orderBy: { shippedAt: 'desc' },
        take: 120,
      }),
      this.prisma.improvementRecord.findMany({
        where: { retestedById: userId, retestedAt: { not: null } },
        select: { retestedAt: true },
        orderBy: { retestedAt: 'desc' },
        take: 120,
      }),
      this.prisma.testCampaign.findFirst({
        where: {
          status: 'PUBLISHED',
          creatorId: { not: userId },
          project: {
            isPrivate: false,
            members: {
              none: { userId, role: { in: ['OWNER', 'MAINTAINER'] } },
            },
          },
        },
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        select: { id: true, title: true },
      }),
    ]);

    if (!user) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'User account not found.',
      });
    }

    const pendingReviewsCount = pendingSubmissions.length;
    const creditBalance = user.creditBalance;

    const activityDates: Date[] = [];
    for (const s of mySubmissions) activityDates.push(s.createdAt);
    for (const r of myReviews) {
      if (r.reviewedAt) activityDates.push(r.reviewedAt);
    }
    for (const imp of myImprovements) activityDates.push(imp.shippedAt);
    for (const ret of myRetests) {
      if (ret.retestedAt) activityDates.push(ret.retestedAt);
    }

    const activeWeeksStreak = computeActiveWeeksStreak(activityDates);

    let nextBestAction: {
      title: string;
      description: string;
      ctaLabel: string;
      href: string;
      rewardBadge: string;
    };

    if (pendingRetestsCount > 0 && pendingRetestItem) {
      nextBestAction = {
        title: `Confirm fix retest: ${pendingRetestItem.title}`,
        description:
          'A founder shipped a fix linked to your helpful finding. Verify it works to close the loop.',
        ctaLabel: 'Confirm Retest',
        href: `/validate?campaignId=${encodeURIComponent(pendingRetestItem.campaignId)}`,
        rewardBadge: '+5 Rep · +1 Credit',
      };
    } else if (pendingReviewsCount > 0 && pendingSubmissions[0]) {
      nextBestAction = {
        title: `Review ${pendingReviewsCount} pending tester ${pendingReviewsCount === 1 ? 'finding' : 'findings'}`,
        description:
          'Mark actionable feedback Helpful to reward contributors and boost your sprint Readiness Score.',
        ctaLabel: 'Review Findings',
        href: `/validate?campaignId=${encodeURIComponent(pendingSubmissions[0].campaignId)}`,
        rewardBadge: `${pendingReviewsCount} Waiting`,
      };
    } else if (creditBalance === 0) {
      nextBestAction = {
        title: 'Earn +1 Sprint Credit by testing an open product',
        description:
          'You have 0 launch credits left. Submit one verified finding on another founder sprint to unlock your next launch.',
        ctaLabel: 'Earn +1 Credit',
        href: openSprint ? `/validate?campaignId=${encodeURIComponent(openSprint.id)}` : '/validate',
        rewardBadge: '+10 Rep · +1 Credit',
      };
    } else if (openSprint) {
      nextBestAction = {
        title: `Keep your streak active on "${openSprint.title}"`,
        description:
          'Inspect a fellow founder’s live sprint, complete one test task, and earn Proof-of-Impact points + credits.',
        ctaLabel: 'Start 3-Min Test',
        href: `/validate?campaignId=${encodeURIComponent(openSprint.id)}`,
        rewardBadge: '+10 Rep · +1 Credit',
      };
    } else {
      nextBestAction = {
        title: 'Launch a structured 3-minute validation sprint',
        description:
          'Share focused test tasks with the community and turn real feedback into verifiable proof.',
        ctaLabel: '+ Launch Sprint',
        href: '/validate?launch=1',
        rewardBadge: `${creditBalance} ${creditBalance === 1 ? 'Credit' : 'Credits'} Ready`,
      };
    }

    return {
      pendingReviewsCount,
      pendingRetestsCount,
      activeWeeksStreak,
      creditBalance,
      nextBestAction,
    };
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

  private async notifyOptInEmail(
    userId: string,
    payload: {
      subject: string;
      heading: string;
      bodyLines: string[];
      ctaLabel?: string;
      ctaPath?: string;
    },
  ): Promise<void> {
    if (!this.emailService) return;
    try {
      const recipient = await this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          email: true,
          isActive: true,
          deletedAt: true,
          emailDigestOptIn: true,
        },
      });
      if (
        !recipient ||
        !recipient.isActive ||
        recipient.deletedAt ||
        !recipient.emailDigestOptIn ||
        recipient.email.endsWith('@deleted.foundersdock.invalid')
      ) {
        return;
      }
      await this.emailService.sendNotification({
        toEmail: recipient.email,
        ...payload,
      });
    } catch {
      // Non-blocking notification email must never fail primary validation mutation
    }
  }

  private normalizeFeedbackText(text: string): string {
    return text.toLowerCase().replace(/\s+/g, ' ').trim();
  }

  private async resolveSafeReputationPoints(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    params: {
      recipientId: string;
      verifierId: string;
      basePoints: number;
      referenceId: string;
      referenceType: string;
    },
  ): Promise<{ points: number; antiSybilNote?: string }> {
    const { recipientId, verifierId, basePoints, referenceId, referenceType } = params;
    let points = basePoints;
    let antiSybilNote: string | undefined;

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    if (typeof tx.reputationEvent?.findFirst === 'function') {
      const reciprocal = await tx.reputationEvent.findFirst({
        where: {
          userId: verifierId,
          points: { gt: 0 },
          createdAt: { gte: sevenDaysAgo },
          OR: [
            { verifiedById: recipientId },
            { campaign: { creatorId: recipientId } },
          ],
        },
        select: { id: true },
      });
      if (reciprocal) {
        points = 0;
        antiSybilNote =
          'Reciprocal A<->B reputation ring dampening applied (7-day window): 0 bonus Rep awarded.';
      }
    }

    if (points > 0 && typeof tx.reputationEvent?.aggregate === 'function') {
      const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const agg = await tx.reputationEvent.aggregate({
        where: {
          userId: recipientId,
          createdAt: { gte: dayAgo },
        },
        _sum: { points: true },
      });
      const earned24h = agg?._sum?.points ?? 0;
      const remaining = Math.max(0, 100 - earned24h);
      if (remaining <= 0) {
        points = 0;
        antiSybilNote = 'Daily 24h reputation velocity cap (100 Rep) reached: 0 bonus Rep awarded.';
      } else if (points > remaining) {
        points = remaining;
        antiSybilNote = `Partial Rep (${remaining}) awarded under the 24h velocity cap (100 Rep).`;
      }
    }

    if (antiSybilNote && typeof tx.auditLog?.create === 'function') {
      await tx.auditLog.create({
        data: {
          actorId: verifierId,
          action: points === 0 ? 'REPUTATION_ANTI_SYBIL_ZEROED' : 'REPUTATION_VELOCITY_CAPPED',
          targetType: referenceType,
          targetId: referenceId,
          metadata: {
            recipientId,
            basePoints,
            awardedPoints: points,
            note: antiSybilNote,
          },
        },
      });
    }

    return { points, ...(antiSybilNote ? { antiSybilNote } : {}) };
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
