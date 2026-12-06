import { describe, expect, it, vi } from 'vitest';
import { loadWorkerEnv } from './config/env';
import {
  processEmailJob,
  processMaintenanceJob,
  processOutboxJob,
  processWeeklyDigestJob,
  type OutboxRecord,
  type OutboxStore,
} from './queues';
import { WorkerRuntime } from './worker';

describe('WorkerRuntime, BullMQ Processors & Env Validation', () => {
  it('fails fast in production when neither REDIS_URL nor DATABASE_URL is configured', () => {
    expect(() => loadWorkerEnv({ NODE_ENV: 'production' })).toThrow();
  });

  it('starts, records heartbeat, and stops gracefully', async () => {
    const env = loadWorkerEnv({
      NODE_ENV: 'test',
      WORKER_HEARTBEAT_MS: '50',
      WORKER_CONCURRENCY: '3',
    });
    const runtime = new WorkerRuntime(env);

    runtime.start();
    expect(runtime.getHealth().status).toBe('running');
    expect(runtime.getHealth().concurrency).toBe(3);
    expect(runtime.getHealth().lastHeartbeatAt).toBeTruthy();

    await runtime.stop();
    expect(runtime.getHealth().status).toBe('stopped');
  });

  it('processes outbox jobs idempotently, retries with backoff, and escalates to DEAD_LETTER', async () => {
    const record: OutboxRecord = {
      id: 'outbox-1',
      eventType: 'notification:new',
      aggregateId: 'notif-1',
      payload: { title: 'Hello' },
      status: 'PENDING',
      attempts: 0,
      maxAttempts: 2,
    };

    const store: OutboxStore = {
      findById: vi.fn(async () => ({ ...record })),
      markProcessed: vi.fn(async (_id, attempts) => {
        record.status = 'PROCESSED';
        record.attempts = attempts;
      }),
      markRetryOrDeadLetter: vi.fn(async (_id, attempts, deadLetter) => {
        record.attempts = attempts;
        record.status = deadLetter ? 'DEAD_LETTER' : 'PENDING';
      }),
    };

    expect(
      await processOutboxJob('outbox-1', store, async () => {
        throw new Error('Temporary failure');
      }),
    ).toBe('RETRY_SCHEDULED');
    expect(record.attempts).toBe(1);
    expect(record.status).toBe('PENDING');

    expect(
      await processOutboxJob('outbox-1', store, async () => {
        throw new Error('Exhausted');
      }),
    ).toBe('DEAD_LETTER');
    expect(record.attempts).toBe(2);
    expect(record.status).toBe('DEAD_LETTER');

    // Already DEAD_LETTER -> skipped idempotently
    expect(await processOutboxJob('outbox-1', store, async () => undefined)).toBe('SKIPPED');
  });

  it('runs maintenance cleanup for expired sessions/tokens and processes email jobs', async () => {
    const maint = await processMaintenanceJob({
      deleteExpiredSessions: vi.fn().mockResolvedValue(4),
      deleteExpiredResetTokens: vi.fn().mockResolvedValue(2),
    });
    expect(maint).toEqual({ expiredSessionsRemoved: 4, expiredResetTokensRemoved: 2 });

    const emailRes = await processEmailJob({
      to: 'founder@innovanta.dev',
      subject: 'Welcome',
      template: 'welcome',
    });
    expect(emailRes.accepted).toBe(true);

    const digestRes = await processWeeklyDigestJob({
      userId: 'user-1',
      toEmail: 'founder@foundersdock.app',
      displayName: 'Founder',
      newReputationPoints: 15,
      newCreditsEarned: 2,
      creditBalance: 4,
      openCampaignsCount: 3,
      pendingRetestsCount: 1,
    });
    expect(digestRes.accepted).toBe(true);
    expect(digestRes.subject).toContain('+15 Rep');
    expect(digestRes.subject).toContain('+2 Credits');
  });
});
