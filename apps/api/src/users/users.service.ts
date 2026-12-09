import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { DiscoveryQuery, UpdateProfileInput } from '@innovanta/validators';
import { CacheService } from '../cache/cache.service';
import { PrismaService } from '../prisma/prisma.service';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class UsersService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(CacheService) private readonly cache?: CacheService,
  ) {}

  async getMyProfile(userId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            role: true,
            creditBalance: true,
            emailDigestOptIn: true,
            createdAt: true,
          },
        },
      },
    });
    if (!profile) {
      throw new NotFoundException({
        code: 'PROFILE_NOT_FOUND',
        message: 'Profile not found.',
      });
    }
    return profile;
  }

  async getPublicProfile(identifier: string, viewerId?: string) {
    const normalizedId = identifier.toLowerCase();
    const load = async () => {
      const where = UUID_REGEX.test(identifier)
        ? { userId: identifier }
        : { username: normalizedId };

      const profile = await this.prisma.profile.findFirst({
        where,
        select: {
          id: true,
          userId: true,
          username: true,
          displayName: true,
          headline: true,
          bio: true,
          skills: true,
          interests: true,
          location: true,
          websiteUrl: true,
          avatarUrl: true,
          portfolioUrl: true,
          visibility: true,
          user: { select: { id: true, role: true, isActive: true, deletedAt: true } },
        },
      });
      if (
        !profile ||
        (profile.user &&
          ('isActive' in profile.user ? profile.user.isActive === false : false)) ||
        Boolean(profile.user && 'deletedAt' in profile.user && profile.user.deletedAt)
      ) {
        throw new NotFoundException({ code: 'PROFILE_NOT_FOUND', message: 'Profile not found.' });
      }
      const safeUser = profile.user
        ? { id: profile.user.id, role: profile.user.role }
        : profile.user;
      return { ...profile, user: safeUser };
    };

    const profile = this.cache
      ? await this.cache.getOrSet(
          'profile',
          normalizedId,
          60,
          load,
          (found) => found.visibility === 'PUBLIC',
        )
      : await load();

    if (profile.visibility === 'PRIVATE' && profile.userId !== viewerId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'This profile is private.' });
    }
    if (profile.visibility === 'CONNECTIONS' && profile.userId !== viewerId) {
      if (!viewerId) {
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'This profile is visible to connections only.',
        });
      }
      const connected = await this.prisma.connectionRequest.findFirst({
        where: {
          status: 'ACCEPTED',
          OR: [
            { requesterId: viewerId, recipientId: profile.userId },
            { requesterId: profile.userId, recipientId: viewerId },
          ],
        },
        select: { id: true },
      });
      if (!connected) {
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'This profile is visible to connections only.',
        });
      }
    }

    return profile;
  }

  async updateMyProfile(userId: string, input: UpdateProfileInput) {
    const existing = await this.prisma.profile.findUnique({
      where: { userId },
      select: { id: true, username: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'PROFILE_NOT_FOUND',
        message: 'Profile not found.',
      });
    }

    try {
      const updated = await this.prisma.profile.update({
        where: { userId },
        data: {
          ...(input.username !== undefined ? { username: input.username.toLowerCase() } : {}),
          ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
          ...(input.headline !== undefined ? { headline: input.headline } : {}),
          ...(input.bio !== undefined ? { bio: input.bio } : {}),
          ...(input.skills !== undefined ? { skills: input.skills } : {}),
          ...(input.interests !== undefined ? { interests: input.interests } : {}),
          ...(input.location !== undefined ? { location: input.location } : {}),
          ...(input.websiteUrl !== undefined
            ? { websiteUrl: input.websiteUrl === '' ? null : input.websiteUrl }
            : {}),
          ...(input.avatarUrl !== undefined
            ? { avatarUrl: input.avatarUrl === '' ? null : input.avatarUrl }
            : {}),
          ...(input.portfolioUrl !== undefined
            ? { portfolioUrl: input.portfolioUrl === '' ? null : input.portfolioUrl }
            : {}),
          ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
        },
        include: {
          user: {
            select: { id: true, email: true, role: true },
          },
        },
      });
      await Promise.all([
        this.cache?.del('profile', userId.toLowerCase()),
        existing.username ? this.cache?.del('profile', existing.username.toLowerCase()) : Promise.resolve(),
        updated.username ? this.cache?.del('profile', updated.username.toLowerCase()) : Promise.resolve(),
        this.cache?.invalidatePrefix('profile-list', ''),
      ]);
      return updated;
    } catch (err) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: unknown }).code === 'P2002'
      ) {
        throw new ConflictException({
          code: 'USERNAME_TAKEN',
          message: 'This username is already taken.',
        });
      }
      throw err;
    }
  }

  async discoverProfiles(viewerId: string | undefined, query: DiscoveryQuery) {
    let connectedUserIds: string[] = [];
    if (viewerId) {
      const connections = await this.prisma.connectionRequest.findMany({
        where: {
          status: 'ACCEPTED',
          OR: [{ requesterId: viewerId }, { recipientId: viewerId }],
        },
        select: { requesterId: true, recipientId: true },
      });
      connectedUserIds = connections.map((c) =>
        c.requesterId === viewerId ? c.recipientId : c.requesterId,
      );
    }

    const visibilityFilter = viewerId
      ? {
          OR: [
            { visibility: 'PUBLIC' as const },
            ...(connectedUserIds.length > 0
              ? [{ visibility: 'CONNECTIONS' as const, userId: { in: connectedUserIds } }]
              : []),
          ],
        }
      : { visibility: 'PUBLIC' as const };

    const excludeViewerFilter = viewerId ? { userId: { not: viewerId } } : {};

    const searchFilter = query.q
      ? {
          OR: [
            { username: { contains: query.q, mode: 'insensitive' as const } },
            { displayName: { contains: query.q, mode: 'insensitive' as const } },
            { headline: { contains: query.q, mode: 'insensitive' as const } },
            { bio: { contains: query.q, mode: 'insensitive' as const } },
            { skills: { has: query.q } },
          ],
        }
      : {};

    const activeUserFilter = {
      user: {
        is: {
          isActive: true,
          deletedAt: null,
          NOT: { email: { endsWith: '@deleted.foundersdock.invalid' } },
        },
      },
    };

    const where = {
      AND: [activeUserFilter, excludeViewerFilter, visibilityFilter, searchFilter],
    };

    const fetchList = async () => {
      const limit = Math.min(50, Math.max(1, Math.trunc(query.limit ?? 20)));
      const skip = query.cursor ? 1 : (query.page - 1) * limit;
      const [rows, total] = await Promise.all([
        this.prisma.profile.findMany({
          where,
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
          ...(query.cursor ? { cursor: { id: query.cursor } } : {}),
          skip,
          take: limit + 1,
          select: {
            id: true,
            userId: true,
            username: true,
            displayName: true,
            headline: true,
            bio: true,
            skills: true,
            interests: true,
            location: true,
            websiteUrl: true,
            avatarUrl: true,
            portfolioUrl: true,
            visibility: true,
            user: {
              select: {
                id: true,
                role: true,
              },
            },
          },
        }),
        this.prisma.profile.count({ where }),
      ]);

      const hasMore = rows.length > limit;
      const items = hasMore ? rows.slice(0, limit) : rows;
      const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

      return {
        items,
        page: query.page,
        limit,
        total,
        nextCursor,
      };
    };

    if (this.cache && !viewerId && !query.q && !query.cursor) {
      const safeLimit = Math.min(50, Math.max(1, Math.trunc(query.limit ?? 20)));
      return this.cache.getOrSet('profile-list', `p${query.page}:l${safeLimit}`, 60, fetchList);
    }
    return fetchList();
  }
}
