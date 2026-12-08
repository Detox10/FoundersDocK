import { describe, expect, it, vi } from 'vitest';
import { UsersService } from './users.service';

describe('UsersService', () => {
  it('excludes the signed-in viewer from discoverProfiles queries', async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        id: 'profile-2',
        userId: 'other-user-2',
        username: 'otherbuilder',
        displayName: 'Other Builder',
        headline: 'Full-stack builder',
        bio: null,
        skills: ['TypeScript'],
        interests: [],
        location: null,
        websiteUrl: null,
        avatarUrl: null,
        portfolioUrl: null,
        visibility: 'PUBLIC',
        user: { id: 'other-user-2', role: 'MEMBER' },
      },
    ]);
    const count = vi.fn().mockResolvedValue(1);
    const connectionFindMany = vi.fn().mockResolvedValue([]);

    const prisma = {
      profile: { findMany, count },
      connectionRequest: { findMany: connectionFindMany },
    };

    const service = new UsersService(prisma as never);
    const result = await service.discoverProfiles('viewer-1', { page: 1, limit: 20 });

    expect(findMany).toHaveBeenCalledTimes(1);
    const queryArgs = findMany.mock.calls[0]?.[0] as {
      where: { AND: Array<Record<string, unknown>> };
    };
    expect(queryArgs.where.AND).toContainEqual({ userId: { not: 'viewer-1' } });
    expect(JSON.stringify(queryArgs.where)).not.toContain('{"userId":"viewer-1"}');
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.userId).toBe('other-user-2');
  });

  it('allows public discovery when viewerId is omitted', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const count = vi.fn().mockResolvedValue(0);

    const prisma = {
      profile: { findMany, count },
      connectionRequest: { findMany: vi.fn() },
    };

    const service = new UsersService(prisma as never);
    await service.discoverProfiles(undefined, { page: 1, limit: 20 });

    const queryArgs = findMany.mock.calls[0]?.[0] as {
      where: { AND: Array<Record<string, unknown>> };
    };
    expect(queryArgs.where.AND).toContainEqual({ visibility: 'PUBLIC' });
    expect(queryArgs.where.AND).not.toContainEqual({ userId: { not: undefined } });
  });
});
