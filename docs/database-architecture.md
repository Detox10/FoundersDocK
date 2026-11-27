# INNOVANTA 2.0 — PostgreSQL Database Architecture & Operations Guide

## 1. Entity-Relationship Overview

```mermaid
erDiagram
  User ||--o| Profile : has
  User ||--o{ Session : owns
  User ||--o{ Idea : authors
  Idea ||--o{ IdeaComment : receives
  User ||--o{ ConnectionRequest : sends_or_receives
  User ||--o{ ProjectMember : joins
  Project ||--o{ ProjectMember : has
  Project ||--o{ Task : tracks
  Project ||--o{ Milestone : tracks
  User ||--o{ Opportunity : posts
  Opportunity ||--o{ OpportunityApplication : receives
  Conversation ||--o{ ConversationMember : has
  Conversation ||--o{ Message : contains
  User ||--o{ Notification : receives
  User ||--o{ ModerationReport : files_or_reviews
  User ||--o{ AuditLog : triggers
  User ||--o{ Showcase : publishes
  Showcase ||--o{ ShowcaseFeedback : receives
  User ||--o{ MentorshipSession : mentors_or_learns
  User ||--o{ Organization : owns
  Organization ||--o{ OrganizationMember : has
```

## 2. Canonical Connection Engine & SQL Constraints

- `ConnectionRequest` stores `pairUserA = LEAST(requesterId, recipientId)` and `pairUserB = GREATEST(requesterId, recipientId)` with `@@unique([pairUserA, pairUserB])`.
- Explicit SQL `CHECK` constraints in `apps/api/prisma/migrations/20261127000000_init_prod_002/migration.sql`:
  - `ConnectionRequest_no_self_check`: `"requesterId" <> "recipientId"`
  - `ConnectionRequest_canonical_pair_check`: `"pairUserA" < "pairUserB"`
  - `MentorshipSession_no_self_check`: `"mentorId" <> "menteeId"`

## 3. Safe Cascades & Soft-Delete Retention

- `User.deletedAt` (`TIMESTAMPTZ(6)`) + `User.isActive` support non-destructive deactivation.
- `Message.senderId` and `ModerationReport.reporterId` use `ON DELETE SET NULL` so user removal never destroys conversation history for other participants or moderation evidence.
- `Opportunity.posterId` and `Organization.ownerId` use `ON DELETE RESTRICT` so active listings and multi-member organizations cannot be silently orphaned/wiped.

## 4. Index Justification

- `Session(expiresAt)`: supports periodic expired-session cleanup without full table scans.
- `ConnectionRequest(pairUserA, pairUserB)`, `(requesterId, status)`, `(recipientId, status)`: enforces canonical uniqueness and accelerates incoming/outgoing/accepted queries.
- `OpportunityApplication(applicantId, status)`: supports candidate application tracking.
- `Notification(userId, readAt, createdAt)`: accelerates unread count and chronological feed queries.
- `AuditLog(actorId, createdAt)`, `(targetType, targetId)`, `(createdAt)`: accelerates moderation audit trail queries.

## 5. Prisma 5.22.0 Connection Pooling Budget

Assuming a single PostgreSQL primary (`max_connections = 100`, reserving 15 for superuser/monitoring/migrations):
- `apps/api` (2 instances × `connection_limit=20`, `pool_timeout=10`): `40` connections.
- `apps/worker` (2 instances × `connection_limit=10`, `pool_timeout=10`): `20` connections.
- `prisma migrate deploy` / admin tasks: `<= 5` transient connections.
- Total steady-state budget: `65 / 100` connections (or route via PgBouncer in transaction mode for higher horizontal scale).

## 6. Least-Privilege DB Roles & TLS

- **Migration role (`innovanta_migrator`):** DDL privileges (`CREATE`, `ALTER`, `REFERENCES`) used only by CI/release `prisma migrate deploy`.
- **Runtime role (`innovanta_app`):** DML-only (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) on `public` schema tables; no `SUPERUSER` or DDL privileges.
- **TLS:** Require `sslmode=verify-full` in production `DATABASE_URL`.

## 7. Backup, Restore & PITR Strategy

- Daily automated encrypted `pg_basebackup` / managed snapshots + continuous WAL archiving for Point-in-Time Recovery (PITR) targeting `RPO <= 5 minutes` and `RTO <= 30 minutes`.
- Monthly restore drills into an isolated staging PostgreSQL instance verified with `prisma migrate status` and row-count sanity checks.
