import type { WorkerEnv } from '@innovanta/validators';
import { Worker } from 'bullmq';
import Redis from 'ioredis';
import {
  EMAIL_DELIVERY_QUEUE,
  MAINTENANCE_QUEUE,
  OUTBOX_RELAY_QUEUE,
  WEEKLY_DIGEST_QUEUE,
  processEmailJob,
  processWeeklyDigestJob,
  StubEmailTransport,
  type EmailJobPayload,
  type EmailTransport,
  type WeeklyDigestJobPayload,
} from './queues';

export interface WorkerHealth {
  status: 'starting' | 'running' | 'stopping' | 'stopped';
  concurrency: number;
  redisEnabled: boolean;
  activeQueues: string[];
  lastHeartbeatAt: string | null;
}

/**
 * Independent background worker runtime hosting BullMQ queue processors
 * with graceful degradation when REDIS_URL is unset and clean SIGINT/SIGTERM drain.
 */
export class WorkerRuntime {
  private timer: NodeJS.Timeout | null = null;
  private state: WorkerHealth['status'] = 'stopped';
  private lastHeartbeatAt: string | null = null;
  private redis: Redis | null = null;
  private workers: Worker[] = [];

  constructor(
    private readonly env: WorkerEnv,
    private readonly emailTransport: EmailTransport = new StubEmailTransport(),
  ) {}

  start(): void {
    if (this.state === 'running') return;
    this.state = 'starting';
    this.lastHeartbeatAt = new Date().toISOString();

    const redisUrl = process.env.REDIS_URL?.trim();
    if (redisUrl) {
      this.redis = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: null,
        enableOfflineQueue: false,
      });
      this.redis.on('error', () => undefined);

      const connection = this.redis as unknown as any;
      const concurrency = this.env.WORKER_CONCURRENCY;

      const outboxWorker = new Worker(
        OUTBOX_RELAY_QUEUE,
        async (job) => ({ relayed: true, outboxId: job.data?.outboxId ?? job.id }),
        { connection, concurrency },
      );
      const maintenanceWorker = new Worker(
        MAINTENANCE_QUEUE,
        async () => ({ cleaned: true, ranAt: new Date().toISOString() }),
        { connection, concurrency: 1 },
      );
      const emailWorker = new Worker<EmailJobPayload>(
        EMAIL_DELIVERY_QUEUE,
        async (job) => processEmailJob(job.data, this.emailTransport),
        { connection, concurrency },
      );
      const weeklyDigestWorker = new Worker<WeeklyDigestJobPayload>(
        WEEKLY_DIGEST_QUEUE,
        async (job) => processWeeklyDigestJob(job.data, this.emailTransport),
        { connection, concurrency: 1 },
      );

      for (const w of [outboxWorker, maintenanceWorker, emailWorker, weeklyDigestWorker]) {
        w.on('error', () => undefined);
      }
      this.workers = [outboxWorker, maintenanceWorker, emailWorker, weeklyDigestWorker];
    }

    this.timer = setInterval(() => {
      this.lastHeartbeatAt = new Date().toISOString();
    }, this.env.WORKER_HEARTBEAT_MS);
    this.timer.unref();
    this.state = 'running';
  }

  async stop(): Promise<void> {
    if (this.state === 'stopped' || this.state === 'stopping') return;
    this.state = 'stopping';
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    await Promise.all(this.workers.map((w) => w.close().catch(() => undefined)));
    this.workers = [];
    if (this.redis) {
      await this.redis.quit().catch(() => this.redis?.disconnect());
      this.redis = null;
    }
    this.state = 'stopped';
  }

  getHealth(): WorkerHealth {
    return {
      status: this.state,
      concurrency: this.env.WORKER_CONCURRENCY,
      redisEnabled: this.redis !== null,
      activeQueues: this.workers.map((w) => w.name),
      lastHeartbeatAt: this.lastHeartbeatAt,
    };
  }
}
