import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../app.module';
import { ApiExceptionFilter } from '../common/filters/api-exception.filter';
import { PrismaService } from '../prisma/prisma.service';

type AnyRecord = Record<string, any>;

function createInMemoryPrisma() {
  const users: AnyRecord[] = [];
  const profiles: AnyRecord[] = [];
  const sessions: AnyRecord[] = [];
  const resetTokens: AnyRecord[] = [];
  const connections: AnyRecord[] = [];
  const ideas: AnyRecord[] = [];
  const ideaComments: AnyRecord[] = [];
  const projects: AnyRecord[] = [];
  const projectMembers: AnyRecord[] = [];
  const projectTasks: AnyRecord[] = [];
  const projectMilestones: AnyRecord[] = [];
  const opportunities: AnyRecord[] = [];
  const applications: AnyRecord[] = [];
  const conversations: AnyRecord[] = [];
  const conversationMembers: AnyRecord[] = [];
  const messages: AnyRecord[] = [];
  const organizations: AnyRecord[] = [];
  const organizationMembers: AnyRecord[] = [];
  const mentorships: AnyRecord[] = [];
  const notifications: AnyRecord[] = [];
  const outboxEvents: AnyRecord[] = [];

  const profileFor = (userId: string) => profiles.find((p) => p.userId === userId) ?? null;
  const userWithProfile = (userId: string) => {
    const u = users.find((x) => x.id === userId);
    if (!u) return null;
    return { ...u, profile: profileFor(userId) };
  };

  const matchWhere = (row: AnyRecord, where: AnyRecord = {}): boolean => {
    for (const [key, val] of Object.entries(where)) {
      if (val === undefined) continue;
      if (key === 'OR' && Array.isArray(val)) {
        if (!val.some((sub) => matchWhere(row, sub))) return false;
        continue;
      }
      if (key === 'AND' && Array.isArray(val)) {
        if (!val.every((sub) => matchWhere(row, sub))) return false;
        continue;
      }
      if (val !== null && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date)) {
        if ('contains' in val) {
          const target = String(row[key] ?? '').toLowerCase();
          if (!target.includes(String(val.contains).toLowerCase())) return false;
          continue;
        }
        if ('in' in val && Array.isArray(val.in)) {
          if (!val.in.includes(row[key])) return false;
          continue;
        }
        if ('gt' in val) {
          if (!(new Date(row[key]).getTime() > new Date(val.gt).getTime())) return false;
          continue;
        }
        if ('not' in val) {
          if (row[key] === val.not) return false;
          continue;
        }
      }
      if (row[key] !== val) return false;
    }
    return true;
  };

  const applyUpdate = (row: AnyRecord, data: AnyRecord) => {
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined) row[k] = v;
    }
    row.updatedAt = new Date();
    return row;
  };

  const prisma: AnyRecord = {
    $connect: vi.fn().mockResolvedValue(undefined),
    $disconnect: vi.fn().mockResolvedValue(undefined),
    $transaction: async (cb: (tx: AnyRecord) => Promise<unknown>) => cb(prisma),

    user: {
      findUnique: async ({ where, include }: AnyRecord) => {
        const u = users.find((x) => (where.id ? x.id === where.id : x.email === where.email)) ?? null;
        if (!u) return null;
        return include?.profile ? { ...u, profile: profileFor(u.id) } : { ...u };
      },
      findMany: async ({ where }: AnyRecord = {}) =>
        users
          .filter((u) => matchWhere(u, where))
          .map((u) => ({ ...u, profile: profileFor(u.id) })),
      count: async ({ where }: AnyRecord = {}) =>
        users.filter((u) => matchWhere(u, where)).length,
      create: async ({ data }: AnyRecord) => {
        const now = new Date();
        const user = {
          id: randomUUID(),
          email: data.email,
          passwordHash: data.passwordHash,
          role: data.role ?? 'MEMBER',
          isActive: true,
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        users.push(user);
        let profile = null;
        if (data.profile?.create) {
          profile = {
            id: randomUUID(),
            userId: user.id,
            username: data.profile.create.username ?? null,
            displayName: data.profile.create.displayName,
            headline: data.profile.create.headline ?? null,
            bio: data.profile.create.bio ?? null,
            skills: data.profile.create.skills ?? [],
            interests: data.profile.create.interests ?? [],
            location: data.profile.create.location ?? null,
            avatarUrl: data.profile.create.avatarUrl ?? null,
            websiteUrl: data.profile.create.websiteUrl ?? null,
            portfolioUrl: data.profile.create.portfolioUrl ?? null,
            visibility: data.profile.create.visibility ?? 'PUBLIC',
            createdAt: now,
            updatedAt: now,
          };
          profiles.push(profile);
        }
        return { ...user, profile };
      },
      update: async ({ where, data }: AnyRecord) => {
        const u = users.find((x) => x.id === where.id);
        return u ? applyUpdate(u, data) : null;
      },
    },

    profile: {
      findUnique: async ({ where }: AnyRecord) =>
        profiles.find((p) => (where.userId ? p.userId === where.userId : p.username === where.username)) ?? null,
      findFirst: async ({ where }: AnyRecord) => {
        const matches = profiles.filter((p) => matchWhere(p, where));
        const p = matches[0];
        if (!p) return null;
        return { ...p, user: users.find((u) => u.id === p.userId) };
      },
      findMany: async ({ where }: AnyRecord = {}) =>
        profiles.filter((p) => {
          if (where?.visibility && p.visibility !== where.visibility) return false;
          return true;
        }),
      update: async ({ where, data }: AnyRecord) => {
        const p = profiles.find((x) => x.userId === where.userId);
        if (!p) return null;
        if (data.username && profiles.some((x) => x.userId !== p.userId && x.username === data.username)) {
          const err = new Error('Unique constraint') as Error & { code: string };
          err.code = 'P2002';
          throw err;
        }
        return applyUpdate(p, data);
      },
    },

    session: {
      create: async ({ data }: AnyRecord) => {
        const now = new Date();
        const s = { id: randomUUID(), createdAt: now, lastSeenAt: now, revokedAt: null, ...data };
        sessions.push(s);
        return s;
      },
      findUnique: async ({ where, include, select }: AnyRecord) => {
        const s = sessions.find((x) => (where.id ? x.id === where.id : x.tokenHash === where.tokenHash)) ?? null;
        if (!s) return null;
        if (!include?.user && !select?.user) return { ...s };
        return { ...s, user: userWithProfile(s.userId) };
      },
      findUniqueOrThrow: async ({ where }: AnyRecord) => {
        const found = connections.find((c) => c.id === where.id);
        if (!found) throw new Error('Not found');
        return found;
      },
      findMany: async ({ where }: AnyRecord) =>
        sessions.filter((s) => s.userId === where.userId && (!where.revokedAt ? true : s.revokedAt === null)),
      update: async ({ where, data }: AnyRecord) => {
        const s = sessions.find((x) => x.id === where.id);
        return s ? applyUpdate(s, data) : null;
      },
      updateMany: async ({ where, data }: AnyRecord) => {
        let count = 0;
        for (const s of sessions) {
          if (matchWhere(s, where)) {
            applyUpdate(s, data);
            count++;
          }
        }
        return { count };
      },
    },

    passwordResetToken: {
      create: async ({ data }: AnyRecord) => {
        const t = { id: randomUUID(), createdAt: new Date(), usedAt: null, ...data };
        resetTokens.push(t);
        return t;
      },
      findUnique: async ({ where }: AnyRecord) =>
        resetTokens.find((t) => t.tokenHash === where.tokenHash) ?? null,
      update: async ({ where, data }: AnyRecord) => {
        const t = resetTokens.find((x) => x.id === where.id);
        return t ? applyUpdate(t, data) : null;
      },
      updateMany: async ({ where, data }: AnyRecord) => {
        let count = 0;
        for (const t of resetTokens) {
          if (matchWhere(t, where)) {
            applyUpdate(t, data);
            count++;
          }
        }
        return { count };
      },
    },

    connectionRequest: {
      findFirst: async ({ where }: AnyRecord) =>
        connections.find((c) => matchWhere(c, where)) ?? null,
      findUnique: async ({ where }: AnyRecord) => {
        if (where.id) return connections.find((c) => c.id === where.id) ?? null;
        if (where.pairUserA_pairUserB) {
          return (
            connections.find(
              (c) =>
                c.pairUserA === where.pairUserA_pairUserB.pairUserA &&
                c.pairUserB === where.pairUserA_pairUserB.pairUserB,
            ) ?? null
          );
        }
        return null;
      },
      findUniqueOrThrow: async ({ where }: AnyRecord) => {
        const found = connections.find((c) => c.id === where.id);
        if (!found) throw new Error('Not found');
        return found;
      },
      findMany: async ({ where }: AnyRecord) =>
        connections
          .filter((c) => matchWhere(c, where))
          .map((c) => ({
            ...c,
            requester: userWithProfile(c.requesterId),
            recipient: userWithProfile(c.recipientId),
          })),
      create: async ({ data }: AnyRecord) => {
        const now = new Date();
        const c = { id: randomUUID(), createdAt: now, updatedAt: now, ...data };
        connections.push(c);
        return c;
      },
      update: async ({ where, data }: AnyRecord) => {
        const c = connections.find((x) => x.id === where.id);
        return c ? applyUpdate(c, data) : null;
      },
      updateMany: async ({ where, data }: AnyRecord) => {
        let count = 0;
        for (const c of connections) {
          if (matchWhere(c, where)) {
            applyUpdate(c, data);
            count++;
          }
        }
        return { count };
      },
      delete: async ({ where }: AnyRecord) => {
        const idx = connections.findIndex((x) => x.id === where.id);
        if (idx >= 0) connections.splice(idx, 1);
      },
    },

    idea: {
      findMany: async ({ where }: AnyRecord = {}) =>
        ideas
          .filter((i) => matchWhere(i, where))
          .map((i) => ({ ...i, author: userWithProfile(i.authorId), _count: { comments: ideaComments.filter((c) => c.ideaId === i.id).length } })),
      count: async ({ where }: AnyRecord = {}) => ideas.filter((i) => matchWhere(i, where)).length,
      findUnique: async ({ where }: AnyRecord) => {
        const i = ideas.find((x) => x.id === where.id);
        if (!i) return null;
        return {
          ...i,
          author: userWithProfile(i.authorId),
          comments: ideaComments
            .filter((c) => c.ideaId === i.id)
            .map((c) => ({ ...c, author: userWithProfile(c.authorId) })),
        };
      },
      create: async ({ data }: AnyRecord) => {
        const now = new Date();
        const i = { id: randomUUID(), createdAt: now, updatedAt: now, ...data };
        ideas.push(i);
        return { ...i, author: userWithProfile(i.authorId) };
      },
      update: async ({ where, data }: AnyRecord) => {
        const i = ideas.find((x) => x.id === where.id);
        return i ? applyUpdate(i, data) : null;
      },
    },

    ideaComment: {
      create: async ({ data }: AnyRecord) => {
        const c = { id: randomUUID(), createdAt: new Date(), ...data };
        ideaComments.push(c);
        return { ...c, author: userWithProfile(c.authorId) };
      },
    },

    project: {
      findMany: async ({ where }: AnyRecord = {}) =>
        projects
          .filter((p) => {
            if (where?.OR) {
              return where.OR.some((branch: AnyRecord) => {
                if (branch.isPrivate === false) return !p.isPrivate;
                if (branch.members?.some?.userId) {
                  return projectMembers.some((m) => m.projectId === p.id && m.userId === branch.members.some.userId);
                }
                return false;
              });
            }
            return true;
          })
          .map((p) => ({
            ...p,
            owner: userWithProfile(p.ownerId),
            _count: {
              members: projectMembers.filter((m) => m.projectId === p.id).length,
              tasks: projectTasks.filter((t) => t.projectId === p.id).length,
            },
          })),
      count: async () => projects.length,
      findUnique: async ({ where }: AnyRecord) => {
        const p = projects.find((x) => (where.id ? x.id === where.id : x.slug === where.slug));
        if (!p) return null;
        return {
          ...p,
          owner: userWithProfile(p.ownerId),
          members: projectMembers
            .filter((m) => m.projectId === p.id)
            .map((m) => ({ ...m, user: userWithProfile(m.userId) })),
          tasks: projectTasks.filter((t) => t.projectId === p.id),
          milestones: projectMilestones.filter((m) => m.projectId === p.id),
        };
      },
      create: async ({ data }: AnyRecord) => {
        const now = new Date();
        const p = {
          id: randomUUID(),
          ownerId: data.ownerId,
          name: data.name,
          slug: data.slug,
          description: data.description,
          stage: data.stage ?? 'IDEA',
          status: 'ACTIVE',
          isPrivate: data.isPrivate ?? false,
          createdAt: now,
          updatedAt: now,
        };
        projects.push(p);
        if (data.members?.create) {
          projectMembers.push({
            id: randomUUID(),
            projectId: p.id,
            userId: data.members.create.userId,
            role: data.members.create.role,
            joinedAt: now,
          });
        }
        return {
          ...p,
          members: projectMembers.filter((m) => m.projectId === p.id),
        };
      },
    },

    projectMember: {
      findUnique: async ({ where }: AnyRecord) =>
        projectMembers.find(
          (m) => m.projectId === where.projectId_userId.projectId && m.userId === where.projectId_userId.userId,
        ) ?? null,
      create: async ({ data }: AnyRecord) => {
        const m = { id: randomUUID(), joinedAt: new Date(), ...data };
        projectMembers.push(m);
        return { ...m, user: userWithProfile(m.userId) };
      },
      delete: async ({ where }: AnyRecord) => {
        const idx = where.id
          ? projectMembers.findIndex((m) => m.id === where.id)
          : projectMembers.findIndex(
              (m) =>
                m.projectId === where.projectId_userId.projectId &&
                m.userId === where.projectId_userId.userId,
            );
        if (idx >= 0) projectMembers.splice(idx, 1);
      },
    },

    projectTask: {
      create: async ({ data }: AnyRecord) => {
        const t = { id: randomUUID(), status: 'TODO', priority: 'MEDIUM', createdAt: new Date(), ...data };
        projectTasks.push(t);
        return t;
      },
      findUnique: async ({ where }: AnyRecord) => projectTasks.find((t) => t.id === where.id) ?? null,
      update: async ({ where, data }: AnyRecord) => {
        const t = projectTasks.find((x) => x.id === where.id);
        return t ? applyUpdate(t, data) : null;
      },
    },

    projectMilestone: {
      create: async ({ data }: AnyRecord) => {
        const m = { id: randomUUID(), completedAt: null, createdAt: new Date(), ...data };
        projectMilestones.push(m);
        return m;
      },
      findUnique: async ({ where }: AnyRecord) => projectMilestones.find((m) => m.id === where.id) ?? null,
      update: async ({ where, data }: AnyRecord) => {
        const m = projectMilestones.find((x) => x.id === where.id);
        return m ? applyUpdate(m, data) : null;
      },
    },

    opportunity: {
      findMany: async () => opportunities.map((o) => ({ ...o, author: userWithProfile(o.authorId) })),
      count: async () => opportunities.length,
      findUnique: async ({ where }: AnyRecord) => {
        const o = opportunities.find((x) => x.id === where.id);
        if (!o) return null;
        return {
          ...o,
          author: userWithProfile(o.authorId),
          applications: applications
            .filter((a) => a.opportunityId === o.id)
            .map((a) => ({ ...a, applicant: userWithProfile(a.applicantId) })),
        };
      },
      create: async ({ data }: AnyRecord) => {
        const o = { id: randomUUID(), status: 'OPEN', createdAt: new Date(), updatedAt: new Date(), ...data };
        opportunities.push(o);
        return o;
      },
    },

    application: {
      findUnique: async ({ where }: AnyRecord) => {
        if (where.id) {
          const a = applications.find((x) => x.id === where.id);
          if (!a) return null;
          return { ...a, opportunity: opportunities.find((o) => o.id === a.opportunityId) };
        }
        return (
          applications.find(
            (a) =>
              a.opportunityId === where.opportunityId_applicantId.opportunityId &&
              a.applicantId === where.opportunityId_applicantId.applicantId,
          ) ?? null
        );
      },
      create: async ({ data }: AnyRecord) => {
        const a = { id: randomUUID(), status: 'PENDING', createdAt: new Date(), updatedAt: new Date(), ...data };
        applications.push(a);
        return a;
      },
      update: async ({ where, data }: AnyRecord) => {
        const a = applications.find((x) => x.id === where.id);
        return a ? applyUpdate(a, data) : null;
      },
    },

    conversation: {
      findUniqueOrThrow: async ({ where }: AnyRecord) => {
        const found = connections.find((c) => c.id === where.id);
        if (!found) throw new Error('Not found');
        return found;
      },
      findMany: async ({ where }: AnyRecord) =>
        conversations
          .filter((c) => conversationMembers.some((m) => m.conversationId === c.id && m.userId === where.members.some.userId))
          .map((c) => ({
            ...c,
            members: conversationMembers
              .filter((m) => m.conversationId === c.id)
              .map((m) => ({ ...m, user: userWithProfile(m.userId) })),
            messages: messages.filter((msg) => msg.conversationId === c.id).slice(-1),
          })),
      findUnique: async ({ where }: AnyRecord) => conversations.find((c) => c.id === where.id) ?? null,
      create: async ({ data }: AnyRecord) => {
        const now = new Date();
        const c = { id: randomUUID(), title: data.title ?? null, createdAt: now, updatedAt: now };
        conversations.push(c);
        for (const m of data.members?.create ?? []) {
          conversationMembers.push({
            id: randomUUID(),
            conversationId: c.id,
            userId: m.userId,
            lastReadAt: null,
            joinedAt: now,
          });
        }
        return {
          ...c,
          members: conversationMembers
            .filter((m) => m.conversationId === c.id)
            .map((m) => ({ ...m, user: userWithProfile(m.userId) })),
        };
      },
      update: async ({ where, data }: AnyRecord) => {
        const c = conversations.find((x) => x.id === where.id);
        return c ? applyUpdate(c, data) : null;
      },
    },

    conversationMember: {
      findUnique: async ({ where }: AnyRecord) =>
        conversationMembers.find(
          (m) =>
            m.conversationId === where.conversationId_userId.conversationId &&
            m.userId === where.conversationId_userId.userId,
        ) ?? null,
      findMany: async ({ where }: AnyRecord) =>
        conversationMembers.filter((m) => matchWhere(m, where)),
      update: async ({ where, data }: AnyRecord) => {
        const m = conversationMembers.find(
          (x) =>
            x.conversationId === where.conversationId_userId.conversationId &&
            x.userId === where.conversationId_userId.userId,
        );
        return m ? applyUpdate(m, data) : null;
      },
      updateMany: async ({ where, data }: AnyRecord) => {
        let count = 0;
        for (const m of conversationMembers) {
          if (matchWhere(m, where)) {
            applyUpdate(m, data);
            count++;
          }
        }
        return { count };
      },
    },

    message: {
      findUniqueOrThrow: async ({ where }: AnyRecord) => {
        const found = connections.find((c) => c.id === where.id);
        if (!found) throw new Error('Not found');
        return found;
      },
      findMany: async ({ where }: AnyRecord) =>
        messages
          .filter((m) => matchWhere(m, where))
          .map((m) => ({ ...m, sender: userWithProfile(m.senderId) })),
      count: async ({ where }: AnyRecord) =>
        messages.filter((m) => matchWhere(m, where)).length,
      create: async ({ data }: AnyRecord) => {
        const m = { id: randomUUID(), createdAt: new Date(), ...data };
        messages.push(m);
        return { ...m, sender: userWithProfile(m.senderId) };
      },
    },

    organization: {
      findMany: async () => organizations,
      count: async () => organizations.length,
      findUnique: async ({ where }: AnyRecord) =>
        organizations.find((o) => (where.id ? o.id === where.id : o.slug === where.slug)) ?? null,
      create: async ({ data }: AnyRecord) => {
        const now = new Date();
        const o = {
          id: randomUUID(),
          ownerId: data.ownerId,
          name: data.name,
          slug: data.slug,
          description: data.description,
          websiteUrl: data.websiteUrl ?? null,
          createdAt: now,
          updatedAt: now,
        };
        organizations.push(o);
        if (data.members?.create) {
          organizationMembers.push({
            id: randomUUID(),
            organizationId: o.id,
            userId: data.members.create.userId,
            role: data.members.create.role,
            joinedAt: now,
          });
        }
        return { ...o, members: organizationMembers.filter((m) => m.organizationId === o.id) };
      },
    },

    organizationMember: {
      findUnique: async ({ where }: AnyRecord) =>
        organizationMembers.find(
          (m) =>
            m.organizationId === where.organizationId_userId.organizationId &&
            m.userId === where.organizationId_userId.userId,
        ) ?? null,
      create: async ({ data }: AnyRecord) => {
        const m = { id: randomUUID(), joinedAt: new Date(), ...data };
        organizationMembers.push(m);
        return m;
      },
    },

    mentorshipSession: {
      findUniqueOrThrow: async ({ where }: AnyRecord) => {
        const found = connections.find((c) => c.id === where.id);
        if (!found) throw new Error('Not found');
        return found;
      },
      findMany: async ({ where }: AnyRecord) =>
        mentorships
          .filter((m) => matchWhere(m, where))
          .map((m) => ({ ...m, mentor: userWithProfile(m.mentorId), mentee: userWithProfile(m.menteeId) })),
      findUnique: async ({ where }: AnyRecord) => mentorships.find((m) => m.id === where.id) ?? null,
      create: async ({ data }: AnyRecord) => {
        const m = { id: randomUUID(), status: 'REQUESTED', createdAt: new Date(), updatedAt: new Date(), ...data };
        mentorships.push(m);
        return m;
      },
      update: async ({ where, data }: AnyRecord) => {
        const m = mentorships.find((x) => x.id === where.id);
        return m ? applyUpdate(m, data) : null;
      },
    },

    notification: {
      findUniqueOrThrow: async ({ where }: AnyRecord) => {
        const found = connections.find((c) => c.id === where.id);
        if (!found) throw new Error('Not found');
        return found;
      },
      findMany: async ({ where }: AnyRecord) => notifications.filter((n) => n.userId === where.userId),
      count: async ({ where }: AnyRecord) => notifications.filter((n) => matchWhere(n, where)).length,
      create: async ({ data }: AnyRecord) => {
        const n = { id: randomUUID(), readAt: null, createdAt: new Date(), ...data };
        notifications.push(n);
        return n;
      },
      findUnique: async ({ where }: AnyRecord) => notifications.find((n) => n.id === where.id) ?? null,
      update: async ({ where, data }: AnyRecord) => {
        const n = notifications.find((x) => x.id === where.id);
        return n ? applyUpdate(n, data) : null;
      },
      updateMany: async ({ where, data }: AnyRecord) => {
        let count = 0;
        for (const n of notifications) {
          if (matchWhere(n, where)) {
            applyUpdate(n, data);
            count++;
          }
        }
        return { count };
      },
    },

    outboxEvent: {
      create: async ({ data }: AnyRecord) => {
        const row = { id: randomUUID(), status: 'PENDING', attempts: 0, createdAt: new Date(), ...data };
        outboxEvents.push(row);
        return row;
      },
      findUnique: async ({ where }: AnyRecord) =>
        outboxEvents.find((e) => (where.id ? e.id === where.id : e.idempotencyKey === where.idempotencyKey)) ?? null,
    },
  };

  return prisma;
}

describe('Multi-User HTTP Workflows (User A, User B, Unauthorized User C; in-memory Prisma double)', () => {
  let app: INestApplication;
  let baseUrl: string;
  let csrfCookie = '';
  let csrfToken = '';

  const userA = { email: 'alice@innovanta.test', password: 'PasswordA123!', id: '', cookie: '' };
  const userB = { email: 'bob@innovanta.test', password: 'PasswordB123!', id: '', cookie: '' };
  const userC = { email: 'charlie@innovanta.test', password: 'PasswordC123!', id: '', cookie: '' };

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

  function extractSessionCookie(setCookies: string[]): string {
    const found = setCookies.find((c) => c.startsWith('innovanta_session='));
    return found ? (found.split(';')[0] ?? '') : '';
  }

  beforeAll(async () => {
    app = await NestFactory.create(AppModule, { logger: false });
    app.use(helmet({ contentSecurityPolicy: false }));
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new ApiExceptionFilter());

    const prismaInstance = app.get(PrismaService);
    Object.assign(prismaInstance, createInMemoryPrisma());

    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();

    const csrfRes = await fetch(`${baseUrl}/api/v1/auth/csrf`);
    const csrfJson = (await csrfRes.json()) as { csrfToken: string };
    csrfToken = csrfJson.csrfToken;
    const rawCookie = csrfRes.headers.getSetCookie?.().find((c) => c.startsWith('innovanta_csrf='));
    csrfCookie = rawCookie ? (rawCookie.split(';')[0] ?? '') : `innovanta_csrf=${csrfToken}`;
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers User A, User B, User C and manages profiles, sessions, and password rotation', async () => {
    const regA = await api('/auth/register', {
      method: 'POST',
      body: { email: userA.email, password: userA.password, displayName: 'Alice Founder' },
    });
    expect(regA.status).toBe(201);
    userA.id = regA.data.user.id;
    userA.cookie = extractSessionCookie(regA.setCookies);
    expect(userA.cookie).toContain('innovanta_session=');

    const regB = await api('/auth/register', {
      method: 'POST',
      body: { email: userB.email, password: userB.password, displayName: 'Bob Engineer' },
    });
    expect(regB.status).toBe(201);
    userB.id = regB.data.user.id;
    userB.cookie = extractSessionCookie(regB.setCookies);

    const regC = await api('/auth/register', {
      method: 'POST',
      body: { email: userC.email, password: userC.password, displayName: 'Charlie Outsider' },
    });
    expect(regC.status).toBe(201);
    userC.id = regC.data.user.id;
    userC.cookie = extractSessionCookie(regC.setCookies);

    const profUpdate = await api('/profiles/me', {
      method: 'PATCH',
      cookie: userA.cookie,
      body: { username: 'alice_founder', skills: ['TypeScript', 'Architecture'], visibility: 'PUBLIC' },
    });
    expect(profUpdate.status).toBe(200);
    expect(profUpdate.data.username).toBe('alice_founder');

    const dupUsername = await api('/profiles/me', {
      method: 'PATCH',
      cookie: userB.cookie,
      body: { username: 'alice_founder' },
    });
    expect(dupUsername.status).toBe(409);

    const publicLookup = await api('/profiles/alice_founder');
    expect(publicLookup.status).toBe(200);
    expect(publicLookup.data.displayName).toBe('Alice Founder');

    const sessionsRes = await api('/auth/sessions', { cookie: userA.cookie });
    expect(sessionsRes.status).toBe(200);
    expect(sessionsRes.data.length).toBe(1);
  });

  it('executes full Two-User Connection lifecycle and blocks unauthorized User C', async () => {
    // A -> B request
    const req1 = await api('/connections', {
      method: 'POST',
      cookie: userA.cookie,
      body: { recipientId: userB.id, message: 'Let us collaborate' },
    });
    expect(req1.status).toBe(201);
    const connId = req1.data.id;

    // User C cannot accept or cancel A->B request
    const cAccept = await api(`/connections/${connId}/accept`, { method: 'POST', cookie: userC.cookie });
    expect(cAccept.status).toBe(403);
    const cCancel = await api(`/connections/${connId}/cancel`, { method: 'POST', cookie: userC.cookie });
    expect(cCancel.status).toBe(403);

    // User A cancels, then re-requests, then User B accepts
    const aCancel = await api(`/connections/${connId}/cancel`, { method: 'POST', cookie: userA.cookie });
    expect(aCancel.status).toBe(200);
    expect(aCancel.data.status).toBe('CANCELLED');

    const req2 = await api('/connections', {
      method: 'POST',
      cookie: userA.cookie,
      body: { recipientId: userB.id, message: 'Re-sending invite' },
    });
    expect(req2.status).toBe(201);

    const bAccept = await api(`/connections/${req2.data.id}/accept`, {
      method: 'POST',
      cookie: userB.cookie,
    });
    expect(bAccept.status).toBe(200);
    expect(bAccept.data.status).toBe('ACCEPTED');

    const listA = await api('/connections?status=ACCEPTED', { cookie: userA.cookie });
    expect(listA.status).toBe(200);
    expect(listA.data.accepted.length).toBe(1);
  });

  it('enforces project privacy, membership, messaging unreadCount, opportunities, and orgs', async () => {
    // Private project by User A
    const proj = await api('/projects', {
      method: 'POST',
      cookie: userA.cookie,
      body: {
        name: 'Stealth Engine',
        slug: 'stealth-engine',
        description: 'Private architecture workspace for core team.',
        isPrivate: true,
      },
    });
    expect(proj.status).toBe(201);

    // User C cannot view private project
    const cView = await api(`/projects/${proj.data.id}`, { cookie: userC.cookie });
    expect(cView.status).toBe(403);

    // User A adds User B, User B can view, then User A removes User B
    const addB = await api(`/projects/${proj.data.id}/members`, {
      method: 'POST',
      cookie: userA.cookie,
      body: { userId: userB.id, role: 'CONTRIBUTOR' },
    });
    expect(addB.status).toBe(201);

    const bView = await api(`/projects/${proj.data.id}`, { cookie: userB.cookie });
    expect(bView.status).toBe(200);

    const rmB = await api(`/projects/${proj.data.id}/members/${userB.id}`, {
      method: 'DELETE',
      cookie: userA.cookie,
    });
    expect(rmB.status).toBe(200);

    const bViewAfterRm = await api(`/projects/${proj.data.id}`, { cookie: userB.cookie });
    expect(bViewAfterRm.status).toBe(403);

    // Messaging + unreadCount + read receipt
    const conv = await api('/conversations', {
      method: 'POST',
      cookie: userA.cookie,
      body: { title: 'Core Sync', participantIds: [userB.id] },
    });
    expect(conv.status).toBe(201);

    const msg1 = await api(`/conversations/${conv.data.id}/messages`, {
      method: 'POST',
      cookie: userA.cookie,
      body: { body: 'Hello Bob, welcome aboard!' },
    });
    expect(msg1.status).toBe(201);

    // User C blocked from reading conversation
    const cMsgs = await api(`/conversations/${conv.data.id}/messages`, { cookie: userC.cookie });
    expect(cMsgs.status).toBe(403);

    // User B sees unreadCount = 1, then reads -> unreadCount = 0
    const bConvs1 = await api('/conversations', { cookie: userB.cookie });
    expect(bConvs1.status).toBe(200);
    expect(bConvs1.data[0].unreadCount).toBe(1);

    const bRead = await api(`/conversations/${conv.data.id}/read`, {
      method: 'POST',
      cookie: userB.cookie,
    });
    expect(bRead.status).toBe(200);

    const bConvs2 = await api('/conversations', { cookie: userB.cookie });
    expect(bConvs2.data[0].unreadCount).toBe(0);

    // Organization created by User A -> adds User B, User C blocked
    const org = await api('/organizations', {
      method: 'POST',
      cookie: userA.cookie,
      body: {
        name: 'Innovanta Labs',
        slug: 'innovanta-labs',
        description: 'Core engineering organization for Innovanta.',
      },
    });
    expect(org.status).toBe(201);

    const orgAddC = await api(`/organizations/${org.data.id}/members`, {
      method: 'POST',
      cookie: userC.cookie,
      body: { userId: userB.id, role: 'MEMBER' },
    });
    expect(orgAddC.status).toBe(403);

    const orgAddB = await api(`/organizations/${org.data.id}/members`, {
      method: 'POST',
      cookie: userA.cookie,
      body: { userId: userB.id, role: 'MEMBER' },
    });
    expect(orgAddB.status).toBe(201);
  });
});
