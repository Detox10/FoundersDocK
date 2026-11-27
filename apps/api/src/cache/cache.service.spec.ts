import { describe, expect, it, vi } from 'vitest';
import { UsersService } from '../users/users.service';
import type { PrismaService } from '../prisma/prisma.service';
import { CacheService, MAX_CACHE_PAYLOAD_BYTES, type RedisLikeClient } from './cache.service';

function createMemoryRedis(): RedisLikeClient & { store: Map<string, { val: string; ttl: number }> } {
  const store = new Map<string, { val: string; ttl: number }>();
  return {
    store,
    get: vi.fn(async (key: string) => store.get(key)?.val ?? null),
    set: vi.fn(async (key: string, val: string, _mode: 'EX', ttl: number) => {
      store.set(key, { val, ttl });
      return 'OK';
    }),
    del: vi.fn(async (...keys: string[]) => {
      let count = 0;
      for (const k of keys) {
        if (store.delete(k)) count++;
      }
      return count;
    }),
    scan: vi.fn(async (_cursor: string, _m: 'MATCH', pattern: string) => {
      const prefix = pattern.replace(/\*$/, '');
      const matched = Array.from(store.keys()).filter((k) => k.startsWith(prefix));
      return ['0', matched] as [string, string[]];
    }),
    incr: vi.fn(async () => 1),
    pexpire: vi.fn(async () => 1),
    pttl: vi.fn(async () => 1000),
    quit: vi.fn(async () => 'OK'),
    disconnect: vi.fn(),
  };
}

describe('CacheService & Safe Cache-Aside Invariants', () => {
  it('handles cache miss -> hit, TTL jitter, and stampede coalescing', async () => {
    const cache = new CacheService();
    const redis = createMemoryRedis();
    cache.setClientForTesting(redis, true);

    const ttlLow = cache.computeJitteredTtl(60, () => 0);
    const ttlHigh = cache.computeJitteredTtl(60, () => 1);
    expect(ttlLow).toBeGreaterThanOrEqual(51);
    expect(ttlHigh).toBeLessThanOrEqual(69);

    let loaderCalls = 0;
    const loader = async () => {
      loaderCalls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return { ok: true, n: loaderCalls };
    };

    // 10 concurrent misses coalesce into 1 loader execution
    const concurrent = await Promise.all(
      Array.from({ length: 10 }, () => cache.getOrSet('ideas-feed', 'p1', 60, loader)),
    );
    expect(loaderCalls).toBe(1);
    expect(concurrent.every((r) => r.n === 1)).toBe(true);

    // Subsequent call hits Redis without calling loader
    const hit = await cache.getOrSet('ideas-feed', 'p1', 60, loader);
    expect(loaderCalls).toBe(1);
    expect(hit.n).toBe(1);
    expect(cache.getStats().hits).toBe(1);
  });

  it('rejects oversized payloads (>128KB) and degrades gracefully when Redis fails', async () => {
    const cache = new CacheService();
    const redis = createMemoryRedis();
    cache.setClientForTesting(redis, true);

    const bigPayload = { data: 'x'.repeat(MAX_CACHE_PAYLOAD_BYTES + 1024) };
    await cache.getOrSet('ideas-feed', 'big', 60, async () => bigPayload);
    expect(redis.set).not.toHaveBeenCalled();
    expect(cache.getStats().bypass).toBeGreaterThanOrEqual(1);

    // Simulate Redis outage
    redis.get = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    redis.set = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    const fallback = await cache.getOrSet('ideas-feed', 'p2', 60, async () => ({ ok: true }));
    expect(fallback).toEqual({ ok: true });
    expect(cache.getStats().errors).toBeGreaterThanOrEqual(1);
  });

  it('never caches PRIVATE/CONNECTIONS profiles and invalidates PUBLIC profile on update', async () => {
    const cache = new CacheService();
    const redis = createMemoryRedis();
    cache.setClientForTesting(redis, true);

    const mockPrisma = {
      profile: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'p1',
          userId: 'user-private',
          username: 'secret_user',
          displayName: 'Secret User',
          visibility: 'PRIVATE',
          user: { id: 'user-private', role: 'MEMBER' },
        }),
        findUnique: vi.fn().mockResolvedValue({ id: 'p2', username: 'alice' }),
        update: vi.fn().mockResolvedValue({
          id: 'p2',
          userId: 'user-public',
          username: 'alice',
          displayName: 'Alice Updated',
          visibility: 'PUBLIC',
        }),
      },
    } as unknown as PrismaService;

    const users = new UsersService(mockPrisma, cache);

    // Owner views PRIVATE profile -> returned, but NEVER written to Redis
    const priv = await users.getPublicProfile('user-private', 'user-private');
    expect(priv.visibility).toBe('PRIVATE');
    expect(redis.set).not.toHaveBeenCalled();

    // PUBLIC profile -> cached, then invalidated on updateMyProfile
    (mockPrisma.profile.findFirst as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      id: 'p2',
      userId: 'user-public',
      username: 'alice',
      displayName: 'Alice',
      visibility: 'PUBLIC',
      user: { id: 'user-public', role: 'MEMBER' },
    });
    await users.getPublicProfile('alice');
    expect(redis.store.has('innovanta:v1:profile:alice')).toBe(true);

    await users.updateMyProfile('user-public', { displayName: 'Alice Updated' });
    expect(redis.store.has('innovanta:v1:profile:alice')).toBe(false);
  });

  it('benchmarks uncached vs cached public read path (local stubbed Redis)', async () => {
    const cache = new CacheService();
    const redis = createMemoryRedis();
    cache.setClientForTesting(redis, true);

    const dbRead = async () => {
      await new Promise((r) => setTimeout(r, 5));
      return { id: 'idea-1', title: 'Benchmark Idea' };
    };

    const t0 = performance.now();
    await cache.getOrSet('idea', 'idea-1', 60, dbRead);
    const uncachedMs = performance.now() - t0;

    const t1 = performance.now();
    for (let i = 0; i < 20; i++) {
      await cache.getOrSet('idea', 'idea-1', 60, dbRead);
    }
    const cachedAvgMs = (performance.now() - t1) / 20;

    console.log(
      `[benchmark:local-stub] uncached=${uncachedMs.toFixed(2)}ms vs cached_avg=${cachedAvgMs.toFixed(2)}ms`,
    );
    expect(cachedAvgMs).toBeLessThan(uncachedMs);
  });
});
