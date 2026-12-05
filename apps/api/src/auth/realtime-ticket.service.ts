import { Inject, Injectable, Optional } from '@nestjs/common';
import type { RealtimeTokenResponse } from '@innovanta/api-contracts';
import { createHash, randomBytes } from 'node:crypto';
import { CacheService } from '../cache/cache.service';

export const REALTIME_TICKET_TTL_MS = 30_000;
export const REALTIME_TICKET_TTL_SECONDS = 30;
const MAX_MEMORY_TICKETS = 10_000;

export interface RealtimeTicketPayload {
  userId: string;
  sessionId: string;
}

interface MemoryTicketEntry extends RealtimeTicketPayload {
  expiresAt: number;
}

/**
 * Issues and atomically consumes short-lived (30s), single-use Socket.IO
 * handshake tickets hashed with SHA-256. Uses Redis (`realtime:ticket:<sha256>`)
 * when available with a bounded in-memory fallback.
 */
@Injectable()
export class RealtimeTicketService {
  private readonly memoryTickets = new Map<string, MemoryTicketEntry>();

  constructor(@Optional() @Inject(CacheService) private readonly cache?: CacheService) {}

  async issueRealtimeToken(userId: string, sessionId: string): Promise<RealtimeTokenResponse> {
    const token = randomBytes(32).toString('hex');
    const key = this.buildTicketKey(token);
    const serialized = JSON.stringify({ userId, sessionId });

    const redis = this.cache?.getClient();
    if (redis) {
      try {
        await redis.set(key, serialized, 'EX', REALTIME_TICKET_TTL_SECONDS);
        return { token, expiresInSeconds: REALTIME_TICKET_TTL_SECONDS };
      } catch {
        // Fall back cleanly to bounded in-memory store when Redis is unreachable.
      }
    }

    const now = Date.now();
    this.pruneExpired(now);
    if (this.memoryTickets.size >= MAX_MEMORY_TICKETS) {
      const oldestKey = this.memoryTickets.keys().next().value;
      if (oldestKey) {
        this.memoryTickets.delete(oldestKey);
      }
    }
    this.memoryTickets.set(key, {
      userId,
      sessionId,
      expiresAt: now + REALTIME_TICKET_TTL_MS,
    });

    return { token, expiresInSeconds: REALTIME_TICKET_TTL_SECONDS };
  }

  async consumeRealtimeToken(rawToken: string | undefined): Promise<RealtimeTicketPayload | null> {
    if (typeof rawToken !== 'string' || rawToken.length < 32 || rawToken.length > 256) {
      return null;
    }

    const key = this.buildTicketKey(rawToken);
    const redis = this.cache?.getClient();

    if (redis) {
      try {
        let rawPayload: string | null = null;
        if (typeof redis.getdel === 'function') {
          rawPayload = await redis.getdel(key);
        } else if (typeof redis.multi === 'function') {
          const execRes = await redis.multi().get(key).del(key).exec();
          const first = execRes?.[0];
          if (first && !first[0] && typeof first[1] === 'string') {
            rawPayload = first[1];
          }
        } else {
          rawPayload = await redis.get(key);
          if (rawPayload !== null) {
            await redis.del(key);
          }
        }

        if (rawPayload !== null) {
          return this.parsePayload(rawPayload);
        }
      } catch {
        // Fall through cleanly to memory map in case ticket was issued during fallback.
      }
    }

    const now = Date.now();
    const entry = this.memoryTickets.get(key);
    this.memoryTickets.delete(key);
    this.pruneExpired(now);

    if (!entry || entry.expiresAt <= now) {
      return null;
    }

    return { userId: entry.userId, sessionId: entry.sessionId };
  }

  private buildTicketKey(rawToken: string): string {
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    return `realtime:ticket:${tokenHash}`;
  }

  private parsePayload(raw: string): RealtimeTicketPayload | null {
    try {
      const parsed = JSON.parse(raw) as Partial<RealtimeTicketPayload>;
      if (typeof parsed.userId === 'string' && typeof parsed.sessionId === 'string') {
        return { userId: parsed.userId, sessionId: parsed.sessionId };
      }
      return null;
    } catch {
      return null;
    }
  }

  private pruneExpired(now: number): void {
    for (const [k, entry] of this.memoryTickets.entries()) {
      if (entry.expiresAt <= now) {
        this.memoryTickets.delete(k);
      }
    }
  }
}
