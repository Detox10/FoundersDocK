import { Inject, Injectable } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import { CacheService } from './cache.service';

interface MemoryBucket {
  hits: number;
  expiresAt: number;
  blockedUntil: number;
}

/**
 * Distributed-ready ThrottlerStorage backed by Redis when REDIS_URL is configured,
 * with automatic fallback to an in-memory Map when Redis is unset or unreachable.
 */
@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly memory = new Map<string, MemoryBucket>();

  constructor(@Inject(CacheService) private readonly cache: CacheService) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const redis = this.cache.getClient();
    const namespaced = this.cache.buildKey('throttle', `${throttlerName}:${key}`);

    if (redis) {
      try {
        const totalHits = await redis.incr(namespaced);
        if (totalHits === 1) {
          await redis.pexpire(namespaced, ttl);
        }
        const remainingTtl = Math.max(0, await redis.pttl(namespaced));
        const isBlocked = totalHits > limit;
        return {
          totalHits,
          timeToExpire: Math.ceil(remainingTtl / 1000),
          isBlocked,
          timeToBlockExpire: isBlocked ? Math.ceil(blockDuration / 1000) : 0,
        };
      } catch {
        // Fall through to in-memory fallback on Redis outage
      }
    }

    const now = Date.now();
    const existing = this.memory.get(namespaced);
    if (!existing || existing.expiresAt <= now) {
      const bucket: MemoryBucket = {
        hits: 1,
        expiresAt: now + ttl,
        blockedUntil: 0,
      };
      this.memory.set(namespaced, bucket);
      return {
        totalHits: 1,
        timeToExpire: Math.ceil(ttl / 1000),
        isBlocked: false,
        timeToBlockExpire: 0,
      };
    }

    existing.hits += 1;
    const isBlocked = existing.hits > limit;
    if (isBlocked && existing.blockedUntil <= now) {
      existing.blockedUntil = now + blockDuration;
    }

    return {
      totalHits: existing.hits,
      timeToExpire: Math.ceil(Math.max(0, existing.expiresAt - now) / 1000),
      isBlocked,
      timeToBlockExpire: isBlocked
        ? Math.ceil(Math.max(0, existing.blockedUntil - now) / 1000)
        : 0,
    };
  }
}
