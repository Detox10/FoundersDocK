import { Inject, Injectable, OnModuleDestroy, Optional } from '@nestjs/common';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';

export interface EnqueueOutboxInput {
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  maxAttempts?: number;
}

export const OUTBOX_QUEUE_NAME = 'outbox-relay';

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'P2002'
  );
}

@Injectable()
export class OutboxService implements OnModuleDestroy {
  private queue: Queue | null = null;
  private redis: Redis | null = null;

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    const redisUrl = process.env.REDIS_URL?.trim();
    if (redisUrl) {
      this.redis = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: null,
        enableOfflineQueue: false,
      });
      this.redis.on('error', () => {
        // Graceful degradation: Outbox rows remain persisted in PostgreSQL
      });
      this.queue = new Queue(OUTBOX_QUEUE_NAME, {
        connection: this.redis as unknown as any,
        defaultJobOptions: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 1000 },
          removeOnComplete: 1000,
          removeOnFail: 1000,
        },
      });
    }
  }

  /**
   * Persists an OutboxEvent in PostgreSQL (idempotent on idempotencyKey) and
   * best-effort enqueues a BullMQ job when REDIS_URL is configured.
   */
  async enqueue(
    input: EnqueueOutboxInput,
    tx: Pick<PrismaService, 'outboxEvent'> = this.prisma,
  ) {
    let record;
    try {
      record = await tx.outboxEvent.create({
        data: {
          aggregateType: input.aggregateType,
          aggregateId: input.aggregateId,
          eventType: input.eventType,
          payload: input.payload as any,
          idempotencyKey: input.idempotencyKey,
          maxAttempts: input.maxAttempts ?? 5,
        },
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        const existing = await tx.outboxEvent.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
        });
        if (existing) return existing;
      }
      throw err;
    }

    if (this.queue) {
      try {
        await this.queue.add(
          input.eventType,
          { outboxId: record.id },
          { jobId: input.idempotencyKey },
        );
      } catch {
        // Non-fatal: worker relay or retry loop can pick up PENDING row from PostgreSQL
      }
    }

    return record;
  }

  /**
   * Processes a single OutboxEvent with idempotent state transitions, exponential
   * backoff on failure, and DEAD_LETTER escalation when maxAttempts is reached.
   */
  async processEvent(
    outboxId: string,
    dispatcher: (event: {
      id: string;
      eventType: string;
      payload: unknown;
      aggregateId: string;
    }) => Promise<void>,
  ): Promise<'PROCESSED' | 'RETRY_SCHEDULED' | 'DEAD_LETTER' | 'SKIPPED'> {
    const event = await this.prisma.outboxEvent.findUnique({
      where: { id: outboxId },
    });
    if (!event || event.status === 'PROCESSED' || event.status === 'DEAD_LETTER') {
      return 'SKIPPED';
    }

    const nextAttempts = event.attempts + 1;
    try {
      await dispatcher(event);
      await this.prisma.outboxEvent.update({
        where: { id: event.id },
        data: {
          status: 'PROCESSED',
          attempts: nextAttempts,
          processedAt: new Date(),
          lastError: null,
        },
      });
      return 'PROCESSED';
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message.slice(0, 500) : 'Dispatch failed';
      const exhausted = nextAttempts >= event.maxAttempts;
      const delayMs = Math.min(60_000, 1000 * 2 ** (nextAttempts - 1));
      await this.prisma.outboxEvent.update({
        where: { id: event.id },
        data: {
          status: exhausted ? 'DEAD_LETTER' : 'PENDING',
          attempts: nextAttempts,
          nextRetryAt: new Date(Date.now() + delayMs),
          lastError: errorMessage,
        },
      });
      return exhausted ? 'DEAD_LETTER' : 'RETRY_SCHEDULED';
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.queue) {
      await this.queue.close().catch(() => undefined);
    }
    if (this.redis) {
      await this.redis.quit().catch(() => this.redis?.disconnect());
    }
  }
}
