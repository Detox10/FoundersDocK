import { randomBytes } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateCohortInput, JoinCohortInput } from '@innovanta/validators';
import { PrismaService } from '../prisma/prisma.service';
import { computeReadinessScore } from '../validation/validation.service';

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function slugifyCohortName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || 'cohort';
}

export function generateCohortInviteCode(): string {
  const bytes = randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += INVITE_ALPHABET[bytes[i]! % INVITE_ALPHABET.length];
  }
  return `FDK-${suffix}`;
}

@Injectable()
export class CohortsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async createCohort(ownerId: string, input: CreateCohortInput) {
    const slugBase = slugifyCohortName(input.name);
    const cleanDescription = input.description?.trim() ? input.description.trim() : null;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const slug = `${slugBase}-${randomBytes(2).toString('hex')}`;
      const inviteCode = generateCohortInviteCode();

      try {
        const created = await this.prisma.cohort.create({
          data: {
            slug,
            name: input.name,
            organization: input.organization,
            description: cleanDescription,
            inviteCode,
            ownerId,
          },
          include: {
            _count: { select: { projects: true } },
          },
        });

        return {
          id: created.id,
          slug: created.slug,
          name: created.name,
          organization: created.organization,
          description: created.description,
          inviteCode: created.inviteCode,
          ownerId: created.ownerId,
          isOwner: true,
          teamsCount: created._count.projects,
          createdAt: created.createdAt,
        };
      } catch (err) {
        if (this.isUniqueConstraintError(err) && attempt < 4) {
          continue;
        }
        throw err;
      }
    }

    throw new ConflictException({
      code: 'COHORT_CREATION_CONFLICT',
      message: 'Could not allocate a unique cohort code. Please retry.',
    });
  }

  async listMyCohorts(userId: string) {
    const rows = await this.prisma.cohort.findMany({
      where: {
        OR: [
          { ownerId: userId },
          {
            projects: {
              some: {
                project: {
                  members: {
                    some: { userId },
                  },
                },
              },
            },
          },
        ],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { projects: true } },
      },
    });

    return {
      items: rows.map((row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        organization: row.organization,
        description: row.description,
        inviteCode: row.ownerId === userId ? row.inviteCode : null,
        ownerId: row.ownerId,
        isOwner: row.ownerId === userId,
        teamsCount: row._count.projects,
        createdAt: row.createdAt,
      })),
    };
  }

  async joinCohort(userId: string, input: JoinCohortInput) {
    const normalizedCode = input.inviteCode.trim().toUpperCase();
    const cohort = await this.prisma.cohort.findUnique({
      where: { inviteCode: normalizedCode },
      select: { id: true, slug: true, name: true, organization: true },
    });

    if (!cohort) {
      throw new NotFoundException({
        code: 'COHORT_NOT_FOUND',
        message: 'No cohort matched that invite code.',
      });
    }

    const project = await this.prisma.project.findUnique({
      where: { id: input.projectId },
      include: {
        members: {
          select: { userId: true, role: true },
        },
      },
    });

    if (!project) {
      throw new NotFoundException({
        code: 'PROJECT_NOT_FOUND',
        message: 'Project not found.',
      });
    }

    const isOwner = project.members.some((m) => m.userId === userId && m.role === 'OWNER');
    if (!isOwner) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only the project owner can enroll a team project into a cohort.',
      });
    }

    const existing = await this.prisma.cohortProject.findUnique({
      where: {
        cohortId_projectId: {
          cohortId: cohort.id,
          projectId: project.id,
        },
      },
      select: { id: true },
    });

    if (existing) {
      return {
        joined: true,
        alreadyJoined: true,
        cohort,
      };
    }

    try {
      await this.prisma.cohortProject.create({
        data: {
          cohortId: cohort.id,
          projectId: project.id,
        },
      });
    } catch (err) {
      if (this.isUniqueConstraintError(err)) {
        return {
          joined: true,
          alreadyJoined: true,
          cohort,
        };
      }
      throw err;
    }

    return {
      joined: true,
      alreadyJoined: false,
      cohort,
    };
  }

  async getCohortBySlug(slugRaw: string, viewerId?: string) {
    const slug = slugRaw.trim().toLowerCase();
    const cohort = await this.prisma.cohort.findUnique({
      where: { slug },
      include: {
        projects: {
          orderBy: { joinedAt: 'asc' },
          include: {
            project: {
              select: {
                id: true,
                name: true,
                slug: true,
                stage: true,
                isPrivate: true,
                members: {
                  select: {
                    userId: true,
                    role: true,
                    user: {
                      select: {
                        id: true,
                        isActive: true,
                        deletedAt: true,
                        profile: {
                          select: {
                            displayName: true,
                            username: true,
                          },
                        },
                      },
                    },
                  },
                },
                testCampaigns: {
                  where: { status: { in: ['PUBLISHED', 'CLOSED'] } },
                  orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
                  include: {
                    missions: { select: { id: true } },
                    submissions: {
                      select: { id: true, missionId: true, status: true },
                    },
                    improvements: {
                      select: { id: true, submissionId: true, retestedAt: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!cohort) {
      throw new NotFoundException({
        code: 'COHORT_NOT_FOUND',
        message: 'Cohort not found.',
      });
    }

    const isOwner = Boolean(viewerId && cohort.ownerId === viewerId);

    let activeSprints = 0;
    let totalFindings = 0;
    let helpfulFindings = 0;
    let shippedFixes = 0;
    let verifiedRetests = 0;

    const teams = cohort.projects
      .filter((cp) => {
        if (!cp.project.isPrivate) return true;
        return Boolean(
          viewerId &&
            (isOwner || cp.project.members.some((m) => m.userId === viewerId)),
        );
      })
      .map((cp) => {
        const proj = cp.project;
        const ownerMember =
          proj.members.find((m) => m.role === 'OWNER') ?? proj.members[0] ?? null;
        const ownerActive =
          ownerMember?.user &&
          ownerMember.user.isActive !== false &&
          ownerMember.user.deletedAt === null;

        const ownerDisplayName =
          ownerActive && ownerMember?.user.profile?.displayName
            ? ownerMember.user.profile.displayName
            : 'Builder Team';
        const ownerUsername =
          ownerActive && ownerMember?.user.profile?.username
            ? ownerMember.user.profile.username
            : null;

        const campaigns = proj.testCampaigns ?? [];
        const latestCampaign = campaigns[0] ?? null;

        let teamTotalFindings = 0;
        let teamHelpfulFindings = 0;
        let teamShippedFixes = 0;
        let teamVerifiedRetests = 0;

        for (const camp of campaigns) {
          if (camp.status === 'PUBLISHED') activeSprints += 1;
          teamTotalFindings += camp.submissions.length;
          teamHelpfulFindings += camp.submissions.filter((s) => s.status === 'HELPFUL').length;
          teamShippedFixes += camp.improvements.length;
          teamVerifiedRetests += camp.improvements.filter((i) => i.retestedAt !== null).length;
        }

        let readinessScore = 0;
        if (latestCampaign) {
          const totalMissions = latestCampaign.missions.length;
          const coveredMissions = new Set(latestCampaign.submissions.map((s) => s.missionId)).size;
          const helpfulIds = new Set(
            latestCampaign.submissions
              .filter((s) => s.status === 'HELPFUL')
              .map((s) => s.id),
          );
          const resolvedHelpfulCount = new Set(
            latestCampaign.improvements
              .map((i) => i.submissionId)
              .filter((id): id is string => Boolean(id && helpfulIds.has(id))),
          ).size;
          readinessScore = computeReadinessScore({
            totalMissions,
            coveredMissions,
            helpfulTotal: helpfulIds.size,
            resolvedHelpfulCount,
            shippedFixes: latestCampaign.improvements.length,
            verifiedRetests: latestCampaign.improvements.filter((i) => i.retestedAt !== null).length,
          });
        }

        totalFindings += teamTotalFindings;
        helpfulFindings += teamHelpfulFindings;
        shippedFixes += teamShippedFixes;
        verifiedRetests += teamVerifiedRetests;

        return {
          projectId: proj.id,
          projectTitle: proj.name,
          projectSlug: proj.slug,
          stage: proj.stage,
          ownerUsername,
          ownerDisplayName,
          latestCampaignId: latestCampaign?.id ?? null,
          readinessScore,
          totalFindings: teamTotalFindings,
          helpfulFindings: teamHelpfulFindings,
          shippedFixes: teamShippedFixes,
          verifiedRetests: teamVerifiedRetests,
          reportHref: latestCampaign ? `/report/${encodeURIComponent(latestCampaign.id)}` : null,
        };
      })
      .sort(
        (a, b) =>
          b.readinessScore - a.readinessScore ||
          b.verifiedRetests - a.verifiedRetests ||
          b.shippedFixes - a.shippedFixes ||
          b.helpfulFindings - a.helpfulFindings ||
          a.projectTitle.localeCompare(b.projectTitle),
      );

    const avgReadinessScore =
      teams.length > 0
        ? Math.round(teams.reduce((sum, item) => sum + item.readinessScore, 0) / teams.length)
        : 0;

    return {
      cohort: {
        id: cohort.id,
        slug: cohort.slug,
        name: cohort.name,
        organization: cohort.organization,
        description: cohort.description,
        inviteCode: isOwner ? cohort.inviteCode : null,
        ownerId: cohort.ownerId,
        isOwner,
        createdAt: cohort.createdAt,
      },
      stats: {
        teamsCount: teams.length,
        activeSprints,
        totalFindings,
        helpfulFindings,
        shippedFixes,
        verifiedRetests,
        avgReadinessScore,
      },
      teams,
    };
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
