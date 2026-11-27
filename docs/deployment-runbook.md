# INNOVANTA 2.0 — Deployment & Environment Runbook (`PROD-008`)

## 1. Independent Deployment Topology
- **Frontend (`innovanta-monorepo/apps/web/Dockerfile`):** Next.js App Router (`PORT=3000`), zero direct database credentials; communicates exclusively with `apps/api` over HTTPS (`NEXT_PUBLIC_API_BASE_URL`).
- **Backend API (`innovanta-monorepo/apps/api/Dockerfile`):** NestJS modular monolith (`PORT=4000`), `/api/v1` REST + `/realtime` Socket.IO, healthcheck on `/api/v1/health/live`.
- **Background Worker (`innovanta-monorepo/apps/worker/Dockerfile`):** Independent BullMQ runtime (`outbox-relay`, `maintenance`, `email-delivery`), clean `SIGINT`/`SIGTERM` drain.
- **Stateful Services:** PostgreSQL 16 (with `pg_trgm` extension) + Redis 7 (persistence + pub/sub + BullMQ + rate limiting) + S3-compatible object storage (future media uploads).

## 2. Environment Separation Matrix
| Environment | Database | Redis | `WEB_ORIGIN` | Secrets |
| :--- | :--- | :--- | :--- | :--- |
| Local Dev | Local Docker (`postgres:16-alpine`) | Local Docker (`redis:7-alpine`) | `http://localhost:3000` | `apps/*/.env` (untracked) |
| CI / Automated Test | Ephemeral Postgres 16 service container | In-memory fallback / ephemeral Redis | `http://localhost:3000` | Ephemeral CI secrets |
| Staging | Managed Postgres (isolated DB) | Managed Redis (isolated instance) | `https://staging.innovanta.example` | Cloud Secret Manager |
| Production | Managed Postgres (Multi-AZ + PITR) | Managed Redis (TLS + `requirepass`) | `https://innovanta.example` | Cloud Secret Manager (`SESSION_SECRET` >= 32 chars) |

Templates are provided at `innovanta-monorepo/apps/api/.env.example`, `innovanta-monorepo/apps/web/.env.example`, and `innovanta-monorepo/apps/worker/.env.example`.

## 3. Controlled Prisma 5.22.0 Migration Rollout
- **Pre-Deployment Checklist:**
  1. Confirm all CI gates pass (`typecheck`, `test:api`, `test:worker`, `prisma_migration_check`, `build`).
  2. **Security Blocker Flag:** Upgrade `next@15.1.6` (and address `pnpm audit` critical/high advisories) before public internet launch.
  3. Take a pre-migration PostgreSQL snapshot.
- **Migration Command (One-Shot Job — NEVER `prisma db push` or reset):**
  - `pnpm --filter @innovanta/api exec prisma migrate deploy`
- **Container Rollout:** Deploy `api` -> verify `/api/v1/health/ready` -> deploy `worker` -> deploy `web`.

## 4. Free / Low-Cost Dev & Staging vs. Realistic Production Hosting Costs
| Tier | Compute (Web + API + Worker) | PostgreSQL 16 + Redis 7 | Monthly Estimate & Limits |
| :--- | :--- | :--- | :--- |
| Local Dev | Docker Desktop (`innovanta-monorepo/docker-compose.yml`) | Local containers | \$0/mo (machine resources only) |
| Free / Hobby Staging | Vercel Hobby (Web) + Render/Railway free/starter (API/Worker) | Neon/Supabase free Postgres + Upstash free Redis | \$0–\$15/mo (cold starts, connection caps, limited retention/bandwidth) |
| Production Baseline | Managed containers (2x API, 1x Worker, CDN/Edge Web) | Managed Postgres (2 vCPU, 4 GB RAM, PITR) + Managed Redis (HA) + S3 | ~\$80–\$180/mo (incurs real compute, Multi-AZ DB, PITR backup, and egress costs) |
