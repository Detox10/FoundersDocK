import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

export interface RedisMultiLike {
  get(key: string): RedisMultiLike;
  del(...keys: string[]): RedisMultiLike;
  exec(): Promise<Array<[Error | null, unknown]> | null>;
}

export interface RedisLikeClient {
  status?: string;
  get(key: string): Promise<string | null>;
  getdel?(key: string): Promise<string | null>;
  multi?(): RedisMultiLike;
  set(key: string, value: string, mode: 'EX', duration: number): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
  scan(cursor: string, matchArg: 'MATCH', pattern: string, countArg: 'COUNT', count: number): Promise<[string, string[]]>;
  incr(key: string): Promise<number>;
  pexpire(key: string, ms: number): Promise<number>;
  pttl(key: string): Promise<number>;
  quit(): Promise<unknown>;
  disconnect(): void;
}

export interface CacheStats {
  redisEnabled: boolean;
  hits: number;
  misses: number;
  bypass: number;
  errors: number;
  hitRatio: number;
}

const KEY_PREFIX = 'innovanta:v1';
export const MAX_CACHE_PAYLOAD_BYTES = 128 * 1024;

@Injectable()
export class CacheService implements OnModuleDestroy {
  private client: RedisLikeClient | null = null;
  private redisEnabled = false;
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private hits = 0;
  private misses = 0;
  private bypass = 0;
  private errors = 0;

  constructor() {
    const redisUrl = process.env.REDIS_URL?.trim();
    if (redisUrl) {
      const redis = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
      });
      redis.on('error', () => {
        this.errors += 1;
      });
      this.client = redis as unknown as RedisLikeClient;
      this.redisEnabled = true;
    }
  }

  /** Test hook to inject an in-memory or failing Redis client without network I/O. */
  setClientForTesting(client: RedisLikeClient | null, enabled = client !== null): void {
    this.client = client;
    this.redisEnabled = enabled;
  }

  getClient(): RedisLikeClient | null {
    return this.redisEnabled ? this.client : null;
  }

  buildKey(domain: string, key: string): string {
    return `${KEY_PREFIX}:${domain}:${key}`;
  }

  computeJitteredTtl(ttlSeconds: number, randomFn: () => number = Math.random): number {
    const base = Math.max(1, Math.floor(ttlSeconds));
    const jitterRange = Math.max(1, Math.floor(base * 0.15));
    const offset = Math.floor((randomFn() * 2 - 1) * jitterRange);
    return Math.max(1, base + offset);
  }

  async getOrSet<T>(
    domain: string,
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>,
    shouldCache: (value: T) => boolean = () => true,
  ): Promise<T> {
    const fullKey = this.buildKey(domain, key);

    if (this.redisEnabled && this.client) {
      try {
        const cached = await this.client.get(fullKey);
        if (cached !== null) {
          this.hits += 1;
          return JSON.parse(cached) as T;
        }
        this.misses += 1;
      } catch {
        this.errors += 1;
      }
    } else {
      this.bypass += 1;
    }

    const existingFlight = this.inFlight.get(fullKey) as Promise<T> | undefined;
    if (existingFlight) {
      return existingFlight;
    }

    const flight = (async () => {
      const fresh = await loader();
      if (this.redisEnabled && this.client) {
        if (!shouldCache(fresh)) {
          this.bypass += 1;
          return fresh;
        }
        try {
          const serialized = JSON.stringify(fresh);
          if (Buffer.byteLength(serialized, 'utf8') > MAX_CACHE_PAYLOAD_BYTES) {
            this.bypass += 1;
            return fresh;
          }
          const ttl = this.computeJitteredTtl(ttlSeconds);
          await this.client.set(fullKey, serialized, 'EX', ttl);
        } catch {
          this.errors += 1;
        }
      }
      return fresh;
    })().finally(() => {
      this.inFlight.delete(fullKey);
    });

    this.inFlight.set(fullKey, flight);
    return flight;
  }

  async del(domain: string, key: string): Promise<void> {
    if (!this.redisEnabled || !this.client) return;
    try {
      await this.client.del(this.buildKey(domain, key));
    } catch {
      this.errors += 1;
    }
  }

  async invalidatePrefix(domain: string, prefix = ''): Promise<void> {
    if (!this.redisEnabled || !this.client) return;
    const pattern = `${this.buildKey(domain, prefix)}*`;
    try {
      let cursor = '0';
      do {
        const [nextCursor, keys] = await this.client.scan(
          cursor,
          'MATCH',
          pattern,
          'COUNT',
          100,
        );
        cursor = nextCursor;
        if (keys.length > 0) {
          await this.client.del(...keys);
        }
      } while (cursor !== '0');
    } catch {
      this.errors += 1;
    }
  }

  getStats(): CacheStats {
    const totalLookups = this.hits + this.misses;
    return {
      redisEnabled: this.redisEnabled,
      hits: this.hits,
      misses: this.misses,
      bypass: this.bypass,
      errors: this.errors,
      hitRatio: totalLookups > 0 ? Number((this.hits / totalLookups).toFixed(4)) : 0,
    };
  }

  resetStats(): void {
    this.hits = 0;
    this.misses = 0;
    this.bypass = 0;
    this.errors = 0;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      try {
        await this.client.quit();
      } catch {
        this.client.disconnect();
      }
    }
  }
}
