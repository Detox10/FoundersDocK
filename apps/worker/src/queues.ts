export const OUTBOX_RELAY_QUEUE = 'outbox-relay';
export const MAINTENANCE_QUEUE = 'maintenance';
export const EMAIL_DELIVERY_QUEUE = 'email-delivery';
export const WEEKLY_DIGEST_QUEUE = 'weekly-digest';

export interface OutboxRecord {
  id: string;
  eventType: string;
  aggregateId: string;
  payload: unknown;
  status: 'PENDING' | 'PROCESSING' | 'PROCESSED' | 'DEAD_LETTER';
  attempts: number;
  maxAttempts: number;
}

export interface OutboxStore {
  findById(id: string): Promise<OutboxRecord | null>;
  markProcessed(id: string, attempts: number, processedAt: Date): Promise<void>;
  markRetryOrDeadLetter(
    id: string,
    attempts: number,
    deadLetter: boolean,
    nextRetryAt: Date,
    lastError: string,
  ): Promise<void>;
}

export interface MaintenanceStore {
  deleteExpiredSessions(now: Date): Promise<number>;
  deleteExpiredResetTokens(now: Date): Promise<number>;
}

export interface EmailJobPayload {
  to: string;
  subject: string;
  template: string;
}

export interface WeeklyDigestJobPayload {
  userId: string;
  toEmail: string;
  displayName: string;
  newReputationPoints: number;
  newCreditsEarned: number;
  creditBalance: number;
  openCampaignsCount: number;
  pendingRetestsCount: number;
}

export interface EmailTransport {
  send(payload: EmailJobPayload): Promise<{ accepted: boolean; providerId: string }>;
}

export class StubEmailTransport implements EmailTransport {
  async send(payload: EmailJobPayload): Promise<{ accepted: boolean; providerId: string }> {
    const domain = payload.to.includes('@') ? payload.to.split('@')[1] : 'unknown';
    console.info(
      `[worker:email-stub] template=${payload.template} recipientDomain=${domain} subject="${payload.subject}"`,
    );
    return { accepted: true, providerId: `stub-${Date.now()}` };
  }
}

export async function processOutboxJob(
  outboxId: string,
  store: OutboxStore,
  dispatch: (record: OutboxRecord) => Promise<void>,
): Promise<'PROCESSED' | 'RETRY_SCHEDULED' | 'DEAD_LETTER' | 'SKIPPED'> {
  const record = await store.findById(outboxId);
  if (!record || record.status === 'PROCESSED' || record.status === 'DEAD_LETTER') {
    return 'SKIPPED';
  }

  const nextAttempts = record.attempts + 1;
  try {
    await dispatch(record);
    await store.markProcessed(record.id, nextAttempts, new Date());
    return 'PROCESSED';
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 500) : 'Outbox dispatch failed';
    const deadLetter = nextAttempts >= record.maxAttempts;
    const delayMs = Math.min(60_000, 1000 * 2 ** (nextAttempts - 1));
    await store.markRetryOrDeadLetter(
      record.id,
      nextAttempts,
      deadLetter,
      new Date(Date.now() + delayMs),
      message,
    );
    return deadLetter ? 'DEAD_LETTER' : 'RETRY_SCHEDULED';
  }
}

export async function processMaintenanceJob(
  store: MaintenanceStore,
  now: Date = new Date(),
): Promise<{ expiredSessionsRemoved: number; expiredResetTokensRemoved: number }> {
  const [expiredSessionsRemoved, expiredResetTokensRemoved] = await Promise.all([
    store.deleteExpiredSessions(now),
    store.deleteExpiredResetTokens(now),
  ]);
  return { expiredSessionsRemoved, expiredResetTokensRemoved };
}

export async function processEmailJob(
  payload: EmailJobPayload,
  transport: EmailTransport = new StubEmailTransport(),
): Promise<{ accepted: boolean; providerId: string }> {
  return transport.send(payload);
}

export async function processWeeklyDigestJob(
  payload: WeeklyDigestJobPayload,
  transport: EmailTransport = new StubEmailTransport(),
): Promise<{ accepted: boolean; providerId: string; subject: string }> {
  const subject = `FoundersDocK Weekly Digest: +${payload.newReputationPoints} Rep, +${payload.newCreditsEarned} Credits (${payload.openCampaignsCount} open sprints)`;
  const result = await transport.send({
    to: payload.toEmail,
    subject,
    template: 'weekly-digest',
  });
  return { ...result, subject };
}
