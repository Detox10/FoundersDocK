import { ForbiddenException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import type {
  CreateIdeaCommentInput,
  CreateIdeaInput,
  DiscoveryQuery,
  UpdateIdeaInput,
} from '@innovanta/validators';
import { CacheService } from '../cache/cache.service';
import { AuthorizationPolicy } from '../common/auth/authorization.policy';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class IdeasService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(CacheService) private readonly cache?: CacheService,
  ) {}

  async listPublishedIdeas(query: DiscoveryQuery) {
    const fetchPage = async () => {
      const where = {
        status: 'PUBLISHED' as const,
        ...(query.stage ? { stage: query.stage } : {}),
        ...(query.q
          ? {
              OR: [
                { title: { contains: query.q, mode: 'insensitive' as const } },
                { summary: { contains: query.q, mode: 'insensitive' as const } },
                { tags: { has: query.q } },
              ],
            }
          : {}),
      };

      const limit = Math.min(50, Math.max(1, Math.trunc(query.limit ?? 20)));
      const skip = query.cursor ? 1 : (query.page - 1) * limit;
      const [rows, total] = await Promise.all([
        this.prisma.idea.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          ...(query.cursor ? { cursor: { id: query.cursor } } : {}),
          skip,
          take: limit + 1,
          select: {
            id: true,
            authorId: true,
            title: true,
            summary: true,
            stage: true,
            status: true,
            tags: true,
            createdAt: true,
            updatedAt: true,
            author: {
              select: {
                id: true,
                profile: { select: { displayName: true, headline: true } },
              },
            },
            _count: { select: { comments: true } },
          },
        }),
        this.prisma.idea.count({ where }),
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

    if (this.cache && !query.q && !query.cursor) {
      const safeLimit = Math.min(50, Math.max(1, Math.trunc(query.limit ?? 20)));
      const cacheKey = `p${query.page}:l${safeLimit}:s${query.stage ?? 'all'}`;
      return this.cache.getOrSet('ideas-feed', cacheKey, 45, fetchPage);
    }
    return fetchPage();
  }

  async getIdeaById(ideaId: string, viewerId?: string) {
    const load = async () =>
      this.prisma.idea.findUnique({
        where: { id: ideaId },
        select: {
          id: true,
          authorId: true,
          title: true,
          summary: true,
          problem: true,
          solution: true,
          stage: true,
          status: true,
          tags: true,
          createdAt: true,
          updatedAt: true,
          author: {
            select: {
              id: true,
              profile: { select: { displayName: true, headline: true } },
            },
          },
          comments: {
            orderBy: { createdAt: 'asc' },
            take: 100,
            select: {
              id: true,
              body: true,
              createdAt: true,
              author: {
                select: {
                  id: true,
                  profile: { select: { displayName: true } },
                },
              },
            },
          },
        },
      });

    const idea = this.cache
      ? await this.cache.getOrSet(
          'idea',
          ideaId,
          60,
          async () => {
            const found = await load();
            if (!found) {
              throw new NotFoundException({ code: 'IDEA_NOT_FOUND', message: 'Idea not found.' });
            }
            return found;
          },
          (found) => found.status === 'PUBLISHED',
        )
      : await load();

    if (!idea) {
      throw new NotFoundException({ code: 'IDEA_NOT_FOUND', message: 'Idea not found.' });
    }
    if (idea.status !== 'PUBLISHED') {
      AuthorizationPolicy.assertOwner(
        idea.authorId,
        viewerId ?? '',
        'You do not have permission to view this idea.',
      );
    }
    return idea;
  }

  async createIdea(authorId: string, input: CreateIdeaInput) {
    const created = await this.prisma.idea.create({
      data: {
        authorId,
        title: input.title,
        summary: input.summary,
        problem: input.problem,
        solution: input.solution,
        stage: input.stage,
        status: input.status,
        tags: input.tags,
      },
      include: {
        author: {
          select: {
            id: true,
            profile: { select: { displayName: true, headline: true } },
          },
        },
      },
    });
    await this.cache?.invalidatePrefix('ideas-feed', '');
    return created;
  }

  async updateIdea(ideaId: string, actorId: string, input: UpdateIdeaInput) {
    const existing = await this.prisma.idea.findUnique({
      where: { id: ideaId },
      select: { id: true, authorId: true },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'IDEA_NOT_FOUND', message: 'Idea not found.' });
    }
    AuthorizationPolicy.assertOwner(
      existing.authorId,
      actorId,
      'Only the idea author can modify this idea.',
    );

    const updated = await this.prisma.idea.update({
      where: { id: ideaId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.summary !== undefined ? { summary: input.summary } : {}),
        ...(input.problem !== undefined ? { problem: input.problem } : {}),
        ...(input.solution !== undefined ? { solution: input.solution } : {}),
        ...(input.stage !== undefined ? { stage: input.stage } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
      },
    });
    await Promise.all([
      this.cache?.del('idea', ideaId),
      this.cache?.invalidatePrefix('ideas-feed', ''),
    ]);
    return updated;
  }

  async addComment(ideaId: string, authorId: string, input: CreateIdeaCommentInput) {
    const idea = await this.prisma.idea.findUnique({
      where: { id: ideaId },
      select: { id: true, status: true, authorId: true },
    });
    if (!idea) {
      throw new NotFoundException({ code: 'IDEA_NOT_FOUND', message: 'Idea not found.' });
    }
    if (idea.status !== 'PUBLISHED' && idea.authorId !== authorId) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Cannot comment on a non-published idea.',
      });
    }

    const comment = await this.prisma.ideaComment.create({
      data: {
        ideaId,
        authorId,
        body: input.body,
      },
      select: {
        id: true,
        ideaId: true,
        body: true,
        createdAt: true,
        author: {
          select: {
            id: true,
            profile: { select: { displayName: true } },
          },
        },
      },
    });
    await Promise.all([
      this.cache?.del('idea', ideaId),
      this.cache?.invalidatePrefix('ideas-feed', ''),
    ]);
    return comment;
  }
}
