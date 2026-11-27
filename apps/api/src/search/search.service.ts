import { Inject, Injectable, Optional } from '@nestjs/common';
import type { SearchQuery } from '@innovanta/validators';
import { CacheService } from '../cache/cache.service';
import { PrismaService } from '../prisma/prisma.service';

export interface SearchResultItem {
  id: string;
  type: 'user' | 'idea' | 'project' | 'opportunity' | 'organization';
  title: string;
  subtitle: string | null;
  score: number;
  createdAt: Date;
}

function scoreMatch(q: string, primary: string, secondary?: string | null): number {
  const needle = q.toLowerCase();
  const p = primary.toLowerCase();
  const s = (secondary ?? '').toLowerCase();
  if (p === needle) return 4;
  if (p.startsWith(needle)) return 3;
  if (p.includes(needle)) return 2;
  if (s.includes(needle)) return 1;
  return 1;
}

@Injectable()
export class SearchService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(CacheService) private readonly cache?: CacheService,
  ) {}

  async search(query: SearchQuery, viewerId?: string) {
    const normalizedQ = query.q.replace(/\s+/g, ' ').trim();
    const runSearch = async () => {
      const perBucketLimit = query.type === 'all' ? Math.min(20, query.limit) : query.limit + 1;
      const results: SearchResultItem[] = [];

      if (query.type === 'all' || query.type === 'users') {
        const users = await this.prisma.profile.findMany({
          where: {
            visibility: 'PUBLIC',
            OR: [
              { displayName: { contains: normalizedQ, mode: 'insensitive' } },
              { username: { contains: normalizedQ, mode: 'insensitive' } },
              { headline: { contains: normalizedQ, mode: 'insensitive' } },
              { bio: { contains: normalizedQ, mode: 'insensitive' } },
            ],
          },
          take: perBucketLimit,
          select: {
            userId: true,
            displayName: true,
            username: true,
            headline: true,
            bio: true,
            updatedAt: true,
          },
        });
        for (const u of users) {
          results.push({
            id: u.userId,
            type: 'user',
            title: u.displayName,
            subtitle: u.headline ?? (u.username ? `@${u.username}` : null),
            score: scoreMatch(normalizedQ, u.displayName, `${u.username ?? ''} ${u.headline ?? ''} ${u.bio ?? ''}`),
            createdAt: u.updatedAt,
          });
        }
      }

      if (query.type === 'all' || query.type === 'ideas') {
        const ideas = await this.prisma.idea.findMany({
          where: {
            status: 'PUBLISHED',
            OR: [
              { title: { contains: normalizedQ, mode: 'insensitive' } },
              { summary: { contains: normalizedQ, mode: 'insensitive' } },
              { tags: { has: normalizedQ } },
            ],
          },
          take: perBucketLimit,
          select: {
            id: true,
            title: true,
            summary: true,
            createdAt: true,
          },
        });
        for (const i of ideas) {
          results.push({
            id: i.id,
            type: 'idea',
            title: i.title,
            subtitle: i.summary,
            score: scoreMatch(normalizedQ, i.title, i.summary),
            createdAt: i.createdAt,
          });
        }
      }

      if (query.type === 'all' || query.type === 'projects') {
        const projects = await this.prisma.project.findMany({
          where: {
            AND: [
              viewerId
                ? {
                    OR: [{ isPrivate: false }, { members: { some: { userId: viewerId } } }],
                  }
                : { isPrivate: false },
              {
                OR: [
                  { name: { contains: normalizedQ, mode: 'insensitive' } },
                  { description: { contains: normalizedQ, mode: 'insensitive' } },
                ],
              },
            ],
          },
          take: perBucketLimit,
          select: {
            id: true,
            name: true,
            description: true,
            createdAt: true,
          },
        });
        for (const p of projects) {
          results.push({
            id: p.id,
            type: 'project',
            title: p.name,
            subtitle: p.description,
            score: scoreMatch(normalizedQ, p.name, p.description),
            createdAt: p.createdAt,
          });
        }
      }

      if (query.type === 'all' || query.type === 'opportunities') {
        const opps = await this.prisma.opportunity.findMany({
          where: {
            status: 'OPEN',
            OR: [
              { title: { contains: normalizedQ, mode: 'insensitive' } },
              { description: { contains: normalizedQ, mode: 'insensitive' } },
            ],
          },
          take: perBucketLimit,
          select: {
            id: true,
            title: true,
            description: true,
            createdAt: true,
          },
        });
        for (const o of opps) {
          results.push({
            id: o.id,
            type: 'opportunity',
            title: o.title,
            subtitle: o.description,
            score: scoreMatch(normalizedQ, o.title, o.description),
            createdAt: o.createdAt,
          });
        }
      }

      if (query.type === 'all' || query.type === 'organizations') {
        const orgs = await this.prisma.organization.findMany({
          where: {
            OR: [
              { name: { contains: normalizedQ, mode: 'insensitive' } },
              { description: { contains: normalizedQ, mode: 'insensitive' } },
            ],
          },
          take: perBucketLimit,
          select: {
            id: true,
            name: true,
            description: true,
            createdAt: true,
          },
        });
        for (const org of orgs) {
          results.push({
            id: org.id,
            type: 'organization',
            title: org.name,
            subtitle: org.description,
            score: scoreMatch(normalizedQ, org.name, org.description),
            createdAt: org.createdAt,
          });
        }
      }

      results.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

      let startIdx = 0;
      if (query.cursor) {
        const cursorIdx = results.findIndex((r) => r.id === query.cursor);
        if (cursorIdx >= 0) startIdx = cursorIdx + 1;
      }

      const slice = results.slice(startIdx, startIdx + query.limit + 1);
      const hasMore = slice.length > query.limit;
      const items = hasMore ? slice.slice(0, query.limit) : slice;
      const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;

      return {
        query: normalizedQ,
        type: query.type,
        items,
        limit: query.limit,
        nextCursor,
      };
    };

    if (this.cache && !viewerId && !query.cursor) {
      const cacheKey = `${query.type}:${normalizedQ.toLowerCase()}:l${query.limit}`;
      return this.cache.getOrSet('search', cacheKey, 30, runSearch);
    }
    return runSearch();
  }
}
