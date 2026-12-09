import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  githubUsernameSchema,
  safePublicUrlSchema,
  type AddProjectMemberInput,
  type CreateMilestoneInput,
  type CreateProjectInput,
  type CreateTaskInput,
  type DiscoveryQuery,
  type ImportGithubReposInput,
  type UpdateMilestoneInput,
  type UpdateTaskInput,
} from '@innovanta/validators';
import { OAuthService } from '../auth/oauth.service';
import { AuthorizationPolicy } from '../common/auth/authorization.policy';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

export interface GithubSyncRepoItem {
  id: number;
  name: string;
  fullName: string;
  description: string | null;
  repoUrl: string;
  demoUrl: string | null;
  language: string | null;
  stars: number;
  updatedAt: string;
  alreadyImported: boolean;
}

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(NotificationsService) private readonly notifications?: NotificationsService,
    @Optional() @Inject(OAuthService) private readonly oauthService?: OAuthService,
  ) {}

  async listProjects(query: DiscoveryQuery, viewerId?: string) {
    const limit = Math.min(50, Math.max(1, Math.trunc(query.limit ?? 20)));
    const skip = (query.page - 1) * limit;
    const visibilityFilter = viewerId
      ? {
          OR: [{ isPrivate: false }, { members: { some: { userId: viewerId } } }],
        }
      : { isPrivate: false };

    const where = {
      status: { not: 'ARCHIVED' as const },
      ...visibilityFilter,
      ...(query.stage ? { stage: query.stage } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' as const } },
              { description: { contains: query.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.project.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
        include: {
          members: {
            take: 25,
            select: {
              id: true,
              userId: true,
              role: true,
              user: { select: { id: true, profile: { select: { displayName: true } } } },
            },
          },
          _count: { select: { tasks: true, milestones: true } },
        },
      }),
      this.prisma.project.count({ where }),
    ]);

    return { items, page: query.page, limit, total };
  }

  async getProjectById(projectId: string, viewerId?: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: {
        members: {
          take: 100,
          select: {
            id: true,
            userId: true,
            role: true,
            joinedAt: true,
            user: {
              select: {
                id: true,
                profile: { select: { displayName: true, headline: true } },
              },
            },
          },
        },
        tasks: { orderBy: { createdAt: 'desc' }, take: 100 },
        milestones: { orderBy: { createdAt: 'asc' }, take: 100 },
      },
    });
    if (!project) {
      throw new NotFoundException({ code: 'PROJECT_NOT_FOUND', message: 'Project not found.' });
    }
    if (project.isPrivate) {
      const isMember = viewerId && project.members.some((m) => m.userId === viewerId);
      if (!isMember) {
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'This project is private to its members.',
        });
      }
    }
    return project;
  }

  async createProject(ownerId: string, input: CreateProjectInput) {
    const existingSlug = await this.prisma.project.findUnique({
      where: { slug: input.slug },
      select: { id: true },
    });
    if (existingSlug) {
      throw new ConflictException({
        code: 'PROJECT_SLUG_TAKEN',
        message: 'A project with this slug already exists.',
      });
    }

    return this.prisma.project.create({
      data: {
        name: input.name,
        slug: input.slug,
        description: input.description,
        ideaId: input.ideaId,
        stage: input.stage,
        isPrivate: input.isPrivate,
        requiredRoles: input.requiredRoles,
        members: {
          create: {
            userId: ownerId,
            role: 'OWNER',
          },
        },
      },
      include: {
        members: true,
      },
    });
  }

  async addMember(projectId: string, actorId: string, input: AddProjectMemberInput) {
    const actorMembership = await this.requireMembership(projectId, actorId);
    if (actorMembership.role !== 'OWNER' && actorMembership.role !== 'MAINTAINER') {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only project owners or maintainers can manage team membership.',
      });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: { id: true, isActive: true },
    });
    if (!user || !user.isActive) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found.' });
    }

    const existing = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: input.userId } },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException({
        code: 'MEMBER_ALREADY_EXISTS',
        message: 'User is already a member of this project.',
      });
    }

    const member = await this.prisma.projectMember.create({
      data: {
        projectId,
        userId: input.userId,
        role: input.role,
      },
      include: {
        user: { select: { id: true, profile: { select: { displayName: true } } } },
      },
    });

    await this.notifications?.createNotification(
      input.userId,
      'PROJECT_INVITATION',
      'Added to project team',
      `You were added to a project as ${input.role}.`,
    );

    return member;
  }

  async removeMember(projectId: string, targetUserId: string, actorId: string) {
    const actorMembership = await this.requireMembership(projectId, actorId);
    if (actorMembership.role !== 'OWNER' && actorMembership.role !== 'MAINTAINER') {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only project owners or maintainers can remove team members.',
      });
    }

    const target = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: targetUserId } },
      select: { id: true, role: true },
    });
    if (!target) {
      throw new NotFoundException({ code: 'MEMBER_NOT_FOUND', message: 'Member not found.' });
    }
    if (target.role === 'OWNER') {
      throw new BadRequestException({
        code: 'CANNOT_REMOVE_OWNER',
        message: 'Project owner cannot be removed.',
      });
    }

    await this.prisma.projectMember.delete({ where: { id: target.id } });
    return { removed: true, userId: targetUserId };
  }

  async createTask(projectId: string, actorId: string, input: CreateTaskInput) {
    await this.requireMembership(projectId, actorId);
    return this.prisma.task.create({
      data: {
        projectId,
        title: input.title,
        description: input.description,
        assigneeId: input.assigneeId,
        dueAt: input.dueAt ? new Date(input.dueAt) : undefined,
      },
    });
  }

  async updateTask(projectId: string, taskId: string, actorId: string, input: UpdateTaskInput) {
    await this.requireMembership(projectId, actorId);
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      select: { id: true, projectId: true },
    });
    if (!task || task.projectId !== projectId) {
      throw new NotFoundException({ code: 'TASK_NOT_FOUND', message: 'Task not found.' });
    }

    return this.prisma.task.update({
      where: { id: taskId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.assigneeId !== undefined ? { assigneeId: input.assigneeId } : {}),
      },
    });
  }

  async createMilestone(projectId: string, actorId: string, input: CreateMilestoneInput) {
    await this.requireMembership(projectId, actorId);
    return this.prisma.milestone.create({
      data: {
        projectId,
        title: input.title,
        dueAt: input.dueAt ? new Date(input.dueAt) : undefined,
      },
    });
  }

  async updateMilestone(
    projectId: string,
    milestoneId: string,
    actorId: string,
    input: UpdateMilestoneInput,
  ) {
    await this.requireMembership(projectId, actorId);
    const milestone = await this.prisma.milestone.findUnique({
      where: { id: milestoneId },
      select: { id: true, projectId: true },
    });
    if (!milestone || milestone.projectId !== projectId) {
      throw new NotFoundException({
        code: 'MILESTONE_NOT_FOUND',
        message: 'Milestone not found.',
      });
    }

    return this.prisma.milestone.update({
      where: { id: milestoneId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.completed !== undefined
          ? { completedAt: input.completed ? new Date() : null }
          : {}),
      },
    });
  }

  private async requireMembership(projectId: string, userId: string) {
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
    AuthorizationPolicy.assertParticipant(
      membership ? [userId] : [],
      userId,
      'Project membership is required for this action.',
    );
    return membership!;
  }

  private normalizeRepoUrl(url: string): string {
    return url.trim().replace(/\/+$/, '').toLowerCase();
  }

  private slugifyProjectTitle(title: string): string {
    const cleaned = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    return cleaned.length >= 2 ? cleaned : 'github-project';
  }

  private sanitizeDemoUrl(raw: string | null | undefined): string | null {
    if (!raw) return null;
    const parsed = safePublicUrlSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  }

  async listGithubRepos(actorId: string, usernameQuery?: string): Promise<{
    connectedGithubUsername: string | null;
    repos: GithubSyncRepoItem[];
  }> {
    const connected = this.oauthService
      ? await this.oauthService.getConnectedGithubCredentials(actorId)
      : { username: null, accessToken: null };

    const trimmedQuery = usernameQuery?.trim();
    let endpoint: string | null = null;
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'FoundersDocK',
    };

    if (trimmedQuery) {
      const parsedUsername = githubUsernameSchema.safeParse(trimmedQuery);
      if (!parsedUsername.success) {
        throw new BadRequestException({
          code: 'INVALID_GITHUB_USERNAME',
          message: 'GitHub username must be 1-39 alphanumeric or hyphen characters.',
        });
      }
      endpoint = `https://api.github.com/users/${encodeURIComponent(parsedUsername.data)}/repos?sort=updated&per_page=30&type=owner`;
    } else if (connected.accessToken) {
      endpoint = 'https://api.github.com/user/repos?sort=updated&per_page=30&type=owner';
      headers.Authorization = `Bearer ${connected.accessToken}`;
    } else if (connected.username) {
      endpoint = `https://api.github.com/users/${encodeURIComponent(connected.username)}/repos?sort=updated&per_page=30&type=owner`;
    }

    if (!endpoint) {
      return {
        connectedGithubUsername: connected.username,
        repos: [],
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    let ghRes: Response;
    try {
      ghRes = await fetch(endpoint, {
        headers,
        redirect: 'error',
        signal: controller.signal,
      });
    } catch {
      throw new BadGatewayException({
        code: 'GITHUB_API_ERROR',
        message: 'Could not load repositories from GitHub right now. Try again shortly.',
      });
    } finally {
      clearTimeout(timer);
    }
    if (ghRes.status === 404) {
      throw new NotFoundException({
        code: 'GITHUB_USER_NOT_FOUND',
        message: 'GitHub user not found.',
      });
    }
    if (!ghRes.ok) {
      throw new BadGatewayException({
        code: 'GITHUB_API_ERROR',
        message: 'Could not load repositories from GitHub right now. Try again shortly.',
      });
    }

    const rawRepos = (await ghRes.json()) as Array<{
      id: number;
      name: string;
      full_name: string;
      description?: string | null;
      html_url: string;
      homepage?: string | null;
      language?: string | null;
      stargazers_count?: number;
      updated_at: string;
      fork?: boolean;
    }>;

    const existingProjects = await this.prisma.project.findMany({
      where: { members: { some: { userId: actorId } } },
      select: { description: true },
    });
    const existingDescriptions = existingProjects.map((p) => (p.description ?? '').toLowerCase());

    const repos: GithubSyncRepoItem[] = [];
    for (const repo of rawRepos) {
      const repoParsed = safePublicUrlSchema.safeParse(repo.html_url);
      if (!repoParsed.success) continue;
      const normalizedUrl = this.normalizeRepoUrl(repoParsed.data);
      const alreadyImported = existingDescriptions.some((desc) => desc.includes(normalizedUrl));

      repos.push({
        id: repo.id,
        name: repo.name,
        fullName: repo.full_name,
        description: repo.description?.trim() || null,
        repoUrl: repoParsed.data,
        demoUrl: this.sanitizeDemoUrl(repo.homepage),
        language: repo.language ?? null,
        stars: typeof repo.stargazers_count === 'number' ? repo.stargazers_count : 0,
        updatedAt: repo.updated_at,
        alreadyImported,
      });
    }

    return {
      connectedGithubUsername: connected.username,
      repos,
    };
  }

  async importGithubRepos(actorId: string, input: ImportGithubReposInput) {
    const existingProjects = await this.prisma.project.findMany({
      where: { members: { some: { userId: actorId } } },
      select: { description: true },
    });
    const existingDescriptions = existingProjects.map((p) => (p.description ?? '').toLowerCase());
    const seenInBatch = new Set<string>();

    const createdProjects = await this.prisma.$transaction(async (tx) => {
      const results = [];
      for (const item of input.repos) {
        const cleanRepoUrl = item.repoUrl.trim().replace(/\/+$/, '');
        const normalizedRepoKey = cleanRepoUrl.toLowerCase();

        if (
          seenInBatch.has(normalizedRepoKey) ||
          existingDescriptions.some((desc) => desc.includes(normalizedRepoKey))
        ) {
          continue;
        }
        seenInBatch.add(normalizedRepoKey);

        const safeDemoUrl = this.sanitizeDemoUrl(item.demoUrl);
        const summaryText = item.summary?.trim() || `Imported from GitHub (${item.title.trim()})`;
        const fullDescription = [
          summaryText,
          '',
          `Repository: ${cleanRepoUrl}`,
          ...(safeDemoUrl ? [`Live Demo: ${safeDemoUrl}`] : []),
        ]
          .join('\n')
          .slice(0, 2000);

        const baseSlug = this.slugifyProjectTitle(item.title);
        let candidateSlug = baseSlug;
        let suffix = 2;
        while (
          await tx.project.findUnique({ where: { slug: candidateSlug }, select: { id: true } })
        ) {
          candidateSlug = `${baseSlug.slice(0, 52)}-${suffix}`;
          suffix += 1;
        }

        const cleanTags = Array.from(
          new Set(item.tags.map((t) => t.trim()).filter((t) => t.length > 0 && t.length <= 60)),
        ).slice(0, 12);

        const created = await tx.project.create({
          data: {
            name: item.title.trim().slice(0, 120),
            slug: candidateSlug,
            description: fullDescription,
            stage: 'BUILD',
            status: 'ACTIVE',
            isPrivate: false,
            requiredRoles: cleanTags,
            members: {
              create: {
                userId: actorId,
                role: 'OWNER',
              },
            },
          },
          include: {
            members: true,
            _count: { select: { tasks: true, milestones: true } },
          },
        });
        results.push(created);
      }
      return results;
    });

    return {
      importedCount: createdProjects.length,
      skippedCount: input.repos.length - createdProjects.length,
      projects: createdProjects,
    };
  }
}
