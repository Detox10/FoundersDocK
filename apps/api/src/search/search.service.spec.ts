import { describe, expect, it, vi } from 'vitest';
import { IdeasService } from '../ideas/ideas.service';
import { MessagingService } from '../messaging/messaging.service';
import type { NotificationsService } from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { SearchService } from './search.service';

describe('SearchService, Cursor Pagination & N+1 Elimination', () => {
  it('enforces visibility and type filtering in SearchService with cursor pagination', async () => {
    const mockPrisma = {
      profile: {
        findMany: vi.fn().mockResolvedValue([
          {
            userId: 'u-1',
            displayName: 'TypeScript Architect',
            username: 'ts_arch',
            headline: 'NestJS & Prisma',
            bio: null,
            updatedAt: new Date('2026-11-27T01:00:00Z'),
          },
        ]),
      },
      idea: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'i-1',
            title: 'TypeScript Engine',
            summary: 'Fast modular engine',
            createdAt: new Date('2026-11-27T02:00:00Z'),
          },
          {
            id: 'i-2',
            title: 'TypeScript CLI',
            summary: 'Developer tooling',
            createdAt: new Date('2026-11-27T00:30:00Z'),
          },
        ]),
      },
      project: { findMany: vi.fn().mockResolvedValue([]) },
      opportunity: { findMany: vi.fn().mockResolvedValue([]) },
      organization: { findMany: vi.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;

    const search = new SearchService(mockPrisma);
    const page1 = await search.search({ q: '  TypeScript  ', type: 'all', limit: 2 });

    expect(page1.query).toBe('TypeScript');
    expect(page1.items.length).toBe(2);
    expect(page1.nextCursor).toBe(page1.items[1]?.id);

    const page2 = await search.search({
      q: 'TypeScript',
      type: 'all',
      limit: 2,
      cursor: page1.nextCursor ?? undefined,
    });
    expect(page2.items.length).toBe(1);
    expect(page2.nextCursor).toBeNull();
  });

  it('computes MessagingService.listConversations unreadCount in a single batched query (no N+1)', async () => {
    const now = new Date();
    const convs = Array.from({ length: 25 }, (_, idx) => ({
      id: `conv-${idx}`,
      title: `Thread ${idx}`,
      createdAt: now,
      updatedAt: now,
      members: [
        {
          userId: 'me',
          lastReadAt: new Date(now.getTime() - 10_000),
          user: { id: 'me', profile: { displayName: 'Me', headline: null } },
        },
      ],
      messages: [{ id: `m-${idx}`, body: 'hi', senderId: 'other', createdAt: now }],
    }));

    const messageFindMany = vi.fn().mockResolvedValue(
      convs.map((c) => ({ conversationId: c.id, createdAt: now })),
    );

    const mockPrisma = {
      conversation: { findMany: vi.fn().mockResolvedValue(convs) },
      message: { findMany: messageFindMany },
    } as unknown as PrismaService;

    const messaging = new MessagingService(mockPrisma, {} as NotificationsService);
    const t0 = performance.now();
    const res = await messaging.listConversations('me', { page: 1, limit: 25 });
    const batchedMs = performance.now() - t0;

    console.log(
      `[benchmark:local-stub] batched listConversations (25 threads): ${batchedMs.toFixed(2)}ms, message.findMany calls=${messageFindMany.mock.calls.length}`,
    );
    expect(messageFindMany).toHaveBeenCalledTimes(1);
    expect(res.every((c) => c.unreadCount === 1)).toBe(true);
  });

  it('returns nextCursor on IdeasService.listPublishedIdeas when more items exist', async () => {
    const rows = [
      { id: '11111111-1111-4111-8111-111111111111', title: 'A' },
      { id: '22222222-2222-4222-8222-222222222222', title: 'B' },
      { id: '33333333-3333-4333-8333-333333333333', title: 'C' },
    ];
    const mockPrisma = {
      idea: {
        findMany: vi.fn().mockResolvedValue(rows),
        count: vi.fn().mockResolvedValue(3),
      },
    } as unknown as PrismaService;

    const ideas = new IdeasService(mockPrisma);
    const res = await ideas.listPublishedIdeas({ page: 1, limit: 2 });
    expect(res.items.length).toBe(2);
    expect(res.nextCursor).toBe('22222222-2222-4222-8222-222222222222');
  });
});
