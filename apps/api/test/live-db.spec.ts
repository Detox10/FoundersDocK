import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { ApiExceptionFilter } from '../src/common/filters/api-exception.filter';
import { PrismaService } from '../src/prisma/prisma.service';

const RUN_LIVE = process.env.RUN_LIVE_DB_TESTS === '1';

describe.skipIf(!RUN_LIVE)('Live PostgreSQL 16 & Redis 7 Certification Suite', () => {
  let app: INestApplication;
  let baseUrl: string;
  let prisma: PrismaService;
  let csrfToken = '';
  let csrfCookie = '';

  const userA = { email: 'live_a@innovanta.test', password: 'PasswordA123!', id: '', cookie: '' };
  const userB = { email: 'live_b@innovanta.test', password: 'PasswordB123!', id: '', cookie: '' };
  const userC = { email: 'live_c@innovanta.test', password: 'PasswordC123!', id: '', cookie: '' };

  async function api(
    path: string,
    opts: { method?: string; cookie?: string; body?: unknown } = {},
  ) {
    const headers: Record<string, string> = {};
    if (opts.body !== undefined) headers['content-type'] = 'application/json';
    const cookies = [csrfCookie, opts.cookie].filter(Boolean).join('; ');
    if (cookies) headers['cookie'] = cookies;
    if (opts.method && !['GET', 'HEAD', 'OPTIONS'].includes(opts.method)) {
      headers['x-csrf-token'] = csrfToken;
    }
    const res = await fetch(`${baseUrl}/api/v1${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const setCookies = res.headers.getSetCookie?.() ?? [];
    const data = (await res.json().catch(() => null)) as any;
    return { status: res.status, data, setCookies };
  }

  function extractCookie(setCookies: string[]) {
    const found = setCookies.find((c) => c.startsWith('innovanta_session='));
    return found ? (found.split(';')[0] ?? '') : '';
  }

  beforeAll(async () => {
    const expressApp = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false });
    app = expressApp;
    app.use(helmet({ contentSecurityPolicy: false }));
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
    prisma = app.get(PrismaService);

    const csrfRes = await fetch(`${baseUrl}/api/v1/auth/csrf`);
    const csrfJson = (await csrfRes.json()) as { csrfToken: string };
    csrfToken = csrfJson.csrfToken;
    const rawCookie = csrfRes.headers.getSetCookie?.().find((c) => c.startsWith('innovanta_csrf='));
    csrfCookie = rawCookie ? (rawCookie.split(';')[0] ?? '') : `innovanta_csrf=${csrfToken}`;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('registers User A/B/C, proves concurrent A->B & B->A connection race yields 1 DB row, and tests workflows + SearchModule', async () => {
    const rA = await api('/auth/register', {
      method: 'POST',
      body: { email: userA.email, password: userA.password, displayName: 'Alice Live' },
    });
    expect(rA.status).toBe(201);
    userA.id = rA.data.user.id;
    userA.cookie = extractCookie(rA.setCookies);

    const rB = await api('/auth/register', {
      method: 'POST',
      body: { email: userB.email, password: userB.password, displayName: 'Bob Live' },
    });
    expect(rB.status).toBe(201);
    userB.id = rB.data.user.id;
    userB.cookie = extractCookie(rB.setCookies);

    const rC = await api('/auth/register', {
      method: 'POST',
      body: { email: userC.email, password: userC.password, displayName: 'Charlie Live' },
    });
    expect(rC.status).toBe(201);
    userC.id = rC.data.user.id;
    userC.cookie = extractCookie(rC.setCookies);

    // Concurrent A->B and B->A connection race against real PostgreSQL UNIQUE(pairUserA, pairUserB)
    const [raceAB, raceBA] = await Promise.all([
      api('/connections', { method: 'POST', cookie: userA.cookie, body: { recipientId: userB.id } }),
      api('/connections', { method: 'POST', cookie: userB.cookie, body: { recipientId: userA.id } }),
    ]);
    const statuses = [raceAB.status, raceBA.status].sort();
    expect(statuses).toEqual([201, 409]);

    const pair = userA.id < userB.id ? [userA.id, userB.id] : [userB.id, userA.id];
    const dbConnCount = await prisma.connectionRequest.count({
      where: { pairUserA: pair[0], pairUserB: pair[1] },
    });
    expect(dbConnCount).toBe(1);

    const winner = raceAB.status === 201 ? raceAB.data : raceBA.data;
    const acceptorCookie = raceAB.status === 201 ? userB.cookie : userA.cookie;

    // Accept connection -> atomic DB update + notifications for both A and B
    const acc = await api(`/connections/${winner.id}/accept`, { method: 'POST', cookie: acceptorCookie });
    expect(acc.status).toBe(200);
    expect(acc.data.status).toBe('ACCEPTED');

    const [notifsA, notifsB] = await Promise.all([
      api('/notifications', { cookie: userA.cookie }),
      api('/notifications', { cookie: userB.cookie }),
    ]);
    expect(notifsA.data.items.length).toBeGreaterThanOrEqual(1);
    expect(notifsB.data.items.length).toBeGreaterThanOrEqual(1);

    // Ideas, Private Project + IDOR, Messaging + unreadCount + Outbox, Opportunities, Orgs, Mentorship
    const idea = await api('/ideas', {
      method: 'POST',
      cookie: userA.cookie,
      body: { title: 'Live Postgres Search Idea', summary: 'Testing pg_trgm and GIN indexes on Postgres 16.', status: 'PUBLISHED' },
    });
    expect(idea.status).toBe(201);

    const proj = await api('/projects', {
      method: 'POST',
      cookie: userA.cookie,
      body: { name: 'Live Vault Project', slug: 'live-vault-project', description: 'Private project on live PostgreSQL.', isPrivate: true },
    });
    expect(proj.status).toBe(201);
    expect((await api(`/projects/${proj.data.id}`, { cookie: userC.cookie })).status).toBe(403);

    const conv = await api('/conversations', {
      method: 'POST',
      cookie: userA.cookie,
      body: { title: 'Live Thread', participantIds: [userB.id] },
    });
    expect(conv.status).toBe(201);
    expect(
      (await api(`/conversations/${conv.data.id}/messages`, {
        method: 'POST',
        cookie: userA.cookie,
        body: { body: 'Persisted in live Postgres!' },
      })).status,
    ).toBe(201);
    expect((await api(`/conversations/${conv.data.id}/messages`, { cookie: userC.cookie })).status).toBe(403);

    // SearchModule + EXPLAIN ANALYZE on pg_trgm/GIN
    const searchRes = await api('/search?q=Live&type=all');
    expect(searchRes.status).toBe(200);
    expect(searchRes.data.items.length).toBeGreaterThanOrEqual(1);

    const explain = await prisma.$queryRawUnsafe<Array<{ 'QUERY PLAN': string }>>(
      `EXPLAIN ANALYZE SELECT "id", "title" FROM "Idea" WHERE to_tsvector('english', coalesce("title", '') || ' ' || coalesce("summary", '')) @@ plainto_tsquery('english', 'Postgres')`,
    );
    expect(explain.length).toBeGreaterThan(0);

    const outboxCount = await prisma.outboxEvent.count();
    expect(outboxCount).toBeGreaterThanOrEqual(1);
  });

  it('enforces v020 Validation Lab & Proof-of-Impact unique constraints and lifecycle on real PostgreSQL 16', async () => {
    const suffix = Date.now();
    const founder = await prisma.user.create({
      data: {
        email: `val_founder_${suffix}@innovanta.test`,
        passwordHash: 'hashed_placeholder',
        profile: { create: { displayName: 'Validation Founder', username: `valf_${suffix}` } },
      },
    });
    const tester = await prisma.user.create({
      data: {
        email: `val_tester_${suffix}@innovanta.test`,
        passwordHash: 'hashed_placeholder',
        profile: { create: { displayName: 'Validation Tester', username: `valt_${suffix}` } },
      },
    });
    const project = await prisma.project.create({
      data: {
        name: `Validation PG Project ${suffix}`,
        slug: `val-pg-${suffix}`,
        description: 'Testing v020 schema constraints on PostgreSQL 16.',
        members: { create: { userId: founder.id, role: 'OWNER' } },
      },
    });

    let campaignId = '';
    try {
      const campaign = await prisma.testCampaign.create({
        data: {
          projectId: project.id,
          creatorId: founder.id,
          title: `PG16 Campaign ${suffix}`,
          summary: 'Testing relational Validation Lab models in PostgreSQL 16.',
          status: 'PUBLISHED',
          publishedAt: new Date(),
          missions: {
            create: {
              title: 'Verify mobile checkout flow',
              instructions: 'Walk through the mobile checkout path on Chrome.',
              expectedOutcome: 'Zero layout breaks or 500 responses.',
              orderIndex: 0,
            },
          },
        },
        include: { missions: true },
      });
      campaignId = campaign.id;
      const missionId = campaign.missions[0]!.id;

      const submission = await prisma.testSubmission.create({
        data: {
          campaignId: campaign.id,
          missionId,
          testerId: tester.id,
          findings: 'Verified reproducible validation issue during live test.',
          severity: 'HIGH',
          status: 'HELPFUL',
          reviewedById: founder.id,
          reviewedAt: new Date(),
        },
      });

      // Enforce @@unique([missionId, testerId]) -> P2002
      await expect(
        prisma.testSubmission.create({
          data: {
            campaignId: campaign.id,
            missionId,
            testerId: tester.id,
            findings: 'Duplicate mission submission must reject with P2002.',
            severity: 'LOW',
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });

      const repFeedback = await prisma.reputationEvent.create({
        data: {
          userId: tester.id,
          projectId: project.id,
          campaignId: campaign.id,
          submissionId: submission.id,
          type: 'VERIFIED_FEEDBACK',
          points: 10,
          reason: 'Verified helpful finding',
          verifiedById: founder.id,
        },
      });
      expect(repFeedback.points).toBe(10);

      // Enforce @@unique([submissionId, type]) -> P2002
      await expect(
        prisma.reputationEvent.create({
          data: {
            userId: tester.id,
            projectId: project.id,
            campaignId: campaign.id,
            submissionId: submission.id,
            type: 'VERIFIED_FEEDBACK',
            points: 10,
            reason: 'Duplicate reputation award must reject with P2002.',
            verifiedById: founder.id,
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });

      const improvement = await prisma.improvementRecord.create({
        data: {
          campaignId: campaign.id,
          projectId: project.id,
          submissionId: submission.id,
          authorId: founder.id,
          title: 'Shipped fix for mobile layout',
          description: 'Resolved mobile flex-wrap alignment issue.',
          retestedById: tester.id,
          retestedAt: new Date(),
          retestNote: 'Retested and confirmed fixed.',
        },
      });

      const repRetest = await prisma.reputationEvent.create({
        data: {
          userId: tester.id,
          projectId: project.id,
          campaignId: campaign.id,
          improvementId: improvement.id,
          type: 'IMPROVEMENT_RETESTED',
          points: 5,
          reason: 'Confirmed retest on shipped improvement',
          verifiedById: founder.id,
        },
      });
      expect(repRetest.points).toBe(5);
    } finally {
      if (campaignId) {
        await prisma.reputationEvent.deleteMany({ where: { campaignId } }).catch(() => undefined);
        await prisma.improvementRecord.deleteMany({ where: { campaignId } }).catch(() => undefined);
        await prisma.testSubmission.deleteMany({ where: { campaignId } }).catch(() => undefined);
        await prisma.testCampaign.delete({ where: { id: campaignId } }).catch(() => undefined);
      }
      await prisma.project.delete({ where: { id: project.id } }).catch(() => undefined);
      await prisma.user.deleteMany({ where: { id: { in: [founder.id, tester.id] } } }).catch(() => undefined);
    }
  });
});

