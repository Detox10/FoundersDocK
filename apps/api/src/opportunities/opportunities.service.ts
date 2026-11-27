import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateApplicationInput,
  CreateOpportunityInput,
  DiscoveryQuery,
  UpdateApplicationStatusInput,
} from '@innovanta/validators';
import { AuthorizationPolicy } from '../common/auth/authorization.policy';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class OpportunitiesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  async listOpenOpportunities(query: DiscoveryQuery) {
    const skip = (query.page - 1) * query.limit;
    const where = {
      status: 'OPEN' as const,
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' as const } },
              { description: { contains: query.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.opportunity.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        select: {
          id: true,
          posterId: true,
          title: true,
          description: true,
          type: true,
          status: true,
          closesAt: true,
          createdAt: true,
          poster: {
            select: {
              id: true,
              profile: { select: { displayName: true } },
            },
          },
          _count: { select: { applications: true } },
        },
      }),
      this.prisma.opportunity.count({ where }),
    ]);

    return { items, page: query.page, limit: query.limit, total };
  }

  async getOpportunityById(opportunityId: string, viewerId?: string) {
    const opportunity = await this.prisma.opportunity.findUnique({
      where: { id: opportunityId },
      include: {
        poster: {
          select: {
            id: true,
            profile: { select: { displayName: true, headline: true } },
          },
        },
        _count: { select: { applications: true } },
      },
    });
    if (!opportunity) {
      throw new NotFoundException({
        code: 'OPPORTUNITY_NOT_FOUND',
        message: 'Opportunity not found.',
      });
    }

    const myApplication = viewerId
      ? await this.prisma.opportunityApplication.findUnique({
          where: { opportunityId_applicantId: { opportunityId, applicantId: viewerId } },
        })
      : null;

    return { ...opportunity, myApplication };
  }

  async createOpportunity(posterId: string, input: CreateOpportunityInput) {
    return this.prisma.opportunity.create({
      data: {
        posterId,
        title: input.title,
        description: input.description,
        type: input.type,
        closesAt: input.closesAt ? new Date(input.closesAt) : undefined,
      },
    });
  }

  async apply(opportunityId: string, applicantId: string, input: CreateApplicationInput) {
    const opportunity = await this.prisma.opportunity.findUnique({
      where: { id: opportunityId },
      select: { id: true, posterId: true, status: true, title: true },
    });
    if (!opportunity) {
      throw new NotFoundException({
        code: 'OPPORTUNITY_NOT_FOUND',
        message: 'Opportunity not found.',
      });
    }
    if (opportunity.posterId === applicantId) {
      throw new BadRequestException({
        code: 'CANNOT_APPLY_OWN_OPPORTUNITY',
        message: 'You cannot apply to your own opportunity.',
      });
    }
    if (opportunity.status !== 'OPEN') {
      throw new ConflictException({
        code: 'OPPORTUNITY_CLOSED',
        message: 'This opportunity is no longer accepting applications.',
      });
    }

    const existing = await this.prisma.opportunityApplication.findUnique({
      where: { opportunityId_applicantId: { opportunityId, applicantId } },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException({
        code: 'APPLICATION_ALREADY_EXISTS',
        message: 'You have already applied to this opportunity.',
      });
    }

    const application = await this.prisma.opportunityApplication.create({
      data: {
        opportunityId,
        applicantId,
        coverNote: input.coverNote,
      },
    });

    await this.notifications.createNotification(
      opportunity.posterId,
      'OPPORTUNITY_APPLICATION',
      'New application received',
      `An applicant applied to "${opportunity.title}".`,
    );

    return application;
  }

  async listApplications(opportunityId: string, actorId: string) {
    const opportunity = await this.prisma.opportunity.findUnique({
      where: { id: opportunityId },
      select: { id: true, posterId: true },
    });
    if (!opportunity) {
      throw new NotFoundException({
        code: 'OPPORTUNITY_NOT_FOUND',
        message: 'Opportunity not found.',
      });
    }
    AuthorizationPolicy.assertOwner(
      opportunity.posterId,
      actorId,
      'Only the opportunity creator can review applications.',
    );

    return this.prisma.opportunityApplication.findMany({
      where: { opportunityId },
      orderBy: { createdAt: 'desc' },
      include: {
        applicant: {
          select: {
            id: true,
            profile: { select: { displayName: true, headline: true, skills: true } },
          },
        },
      },
    });
  }

  async updateApplicationStatus(
    opportunityId: string,
    applicationId: string,
    actorId: string,
    input: UpdateApplicationStatusInput,
  ) {
    const opportunity = await this.prisma.opportunity.findUnique({
      where: { id: opportunityId },
      select: { id: true, posterId: true, title: true },
    });
    if (!opportunity) {
      throw new NotFoundException({
        code: 'OPPORTUNITY_NOT_FOUND',
        message: 'Opportunity not found.',
      });
    }
    AuthorizationPolicy.assertOwner(
      opportunity.posterId,
      actorId,
      'Only the opportunity creator can update application status.',
    );

    const application = await this.prisma.opportunityApplication.findUnique({
      where: { id: applicationId },
      select: { id: true, opportunityId: true, applicantId: true },
    });
    if (!application || application.opportunityId !== opportunityId) {
      throw new NotFoundException({
        code: 'APPLICATION_NOT_FOUND',
        message: 'Application not found.',
      });
    }

    const updated = await this.prisma.opportunityApplication.update({
      where: { id: applicationId },
      data: { status: input.status },
    });

    await this.notifications.createNotification(
      application.applicantId,
      'APPLICATION_STATUS_UPDATED',
      `Application ${input.status.toLowerCase()}`,
      `Your application for "${opportunity.title}" is now ${input.status}.`,
    );

    return updated;
  }
}
