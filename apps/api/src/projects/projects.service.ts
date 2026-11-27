import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  AddProjectMemberInput,
  CreateMilestoneInput,
  CreateProjectInput,
  CreateTaskInput,
  DiscoveryQuery,
  UpdateMilestoneInput,
  UpdateTaskInput,
} from '@innovanta/validators';
import { AuthorizationPolicy } from '../common/auth/authorization.policy';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(NotificationsService) private readonly notifications?: NotificationsService,
  ) {}

  async listProjects(query: DiscoveryQuery, viewerId?: string) {
    const skip = (query.page - 1) * query.limit;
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
        take: query.limit,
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

    return { items, page: query.page, limit: query.limit, total };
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
}
