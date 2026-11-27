import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  AddOrganizationMemberInput,
  CreateOrganizationInput,
  DiscoveryQuery,
} from '@innovanta/validators';
import { CacheService } from '../cache/cache.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class OrganizationsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(NotificationsService) private readonly notifications?: NotificationsService,
    @Optional() @Inject(CacheService) private readonly cache?: CacheService,
  ) {}

  async listOrganizations(query: DiscoveryQuery) {
    const fetchPage = async () => {
      const skip = query.cursor ? 1 : (query.page - 1) * query.limit;
      const where = query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' as const } },
              { description: { contains: query.q, mode: 'insensitive' as const } },
            ],
          }
        : {};

      const [rows, total] = await Promise.all([
        this.prisma.organization.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          ...(query.cursor ? { cursor: { id: query.cursor } } : {}),
          skip,
          take: query.limit + 1,
          select: {
            id: true,
            ownerId: true,
            name: true,
            slug: true,
            description: true,
            websiteUrl: true,
            createdAt: true,
            _count: { select: { members: true } },
          },
        }),
        this.prisma.organization.count({ where }),
      ]);

      const hasMore = rows.length > query.limit;
      const items = hasMore ? rows.slice(0, query.limit) : rows;
      const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

      return { items, page: query.page, limit: query.limit, total, nextCursor };
    };

    if (this.cache && !query.q && !query.cursor) {
      return this.cache.getOrSet('orgs-list', `p${query.page}:l${query.limit}`, 60, fetchPage);
    }
    return fetchPage();
  }

  async createOrganization(ownerId: string, input: CreateOrganizationInput) {
    const existing = await this.prisma.organization.findUnique({
      where: { slug: input.slug },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException({
        code: 'ORG_SLUG_TAKEN',
        message: 'An organization with this slug already exists.',
      });
    }

    const created = await this.prisma.organization.create({
      data: {
        ownerId,
        name: input.name,
        slug: input.slug,
        description: input.description,
        websiteUrl: input.websiteUrl === '' ? null : input.websiteUrl,
        members: {
          create: {
            userId: ownerId,
            role: 'OWNER',
          },
        },
      },
      include: { members: true },
    });
    await this.cache?.invalidatePrefix('orgs-list', '');
    return created;
  }

  async addMember(organizationId: string, actorId: string, input: AddOrganizationMemberInput) {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });
    if (!org) {
      throw new NotFoundException({ code: 'ORG_NOT_FOUND', message: 'Organization not found.' });
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId: actorId } },
      select: { role: true },
    });
    if (!membership || (membership.role !== 'OWNER' && membership.role !== 'ADMIN')) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_ACTION',
        message: 'Only organization owners or admins can add members.',
      });
    }

    const created = await this.prisma.organizationMember.create({
      data: {
        organizationId,
        userId: input.userId,
        role: input.role,
      },
    });

    await this.notifications?.createNotification(
      input.userId,
      'ORGANIZATION_INVITATION',
      'Added to organization',
      `You were added to an organization as ${input.role}.`,
    );

    return created;
  }
}
