# INNOVANTA 2.0 — Technical & Architecture Audit (`INNO-AUD-001` / `INNO-P0-001`)

## 1. Runtime & Package Architecture
- **Web (`apps/web`):** Next.js `15.5.29` App Router, React `19.0.0`, 14 page routes, 0 Next.js API routes. Optional same-origin API rewrite `/api/v1/:path*` → `${API_INTERNAL_URL}/api/v1/:path*` (`apps/web/next.config.mjs:10-18`).
- **API (`apps/api`):** NestJS `10.4.15` modular monolith (`AppModule` importing 18 modules), `/api/v1` global prefix (`main.ts:21`), Zod validation via `ZodValidationPipe`, standardized error envelopes via `ApiExceptionFilter`.
- **Database (`apps/api/prisma/schema.prisma`):** PostgreSQL 16 + Prisma `5.22.0` (`binaryTargets = ["native", "linux-musl-openssl-3.0.x"]`), 25 models, 5 migrations cleanly structured.
- **Worker (`apps/worker`):** BullMQ `5.34.3` + `ioredis@5.4.2` (`outbox-relay`, `maintenance`, `email-delivery` with `StubEmailTransport`), currently **commented out** in `render.yaml:36-49` due to Render `$0` Free tier constraints (no free background worker instances).

## 2. Critical Architectural Findings

### A. Cross-Origin Socket.IO Cookie Auth Mismatch (P0 Blocker for Realtime on Vercel + Render)
- **Cookie Settings (`apps/api/src/auth/auth.constants.ts:1-69`):** In `NODE_ENV=production`, session cookie name is `__Host-innovanta_session` with `Path=/; HttpOnly; SameSite=Lax; Secure` and **no `Domain` attribute**.
- **REST Path:** `apps/web` sets `NEXT_PUBLIC_API_URL="/api/v1"` + `API_INTERNAL_URL="https://innovanta-api.onrender.com"`, keeping REST calls same-origin on `innovanta-2-0.vercel.app`.
- **WebSocket Path (`apps/web/src/lib/realtime.ts:12-26`, `apps/api/src/realtime/realtime.gateway.ts:82-102`):** `createRealtimeClient()` connects directly to `NEXT_PUBLIC_REALTIME_URL` (`https://innovanta-api.onrender.com/realtime`) because Next.js `rewrites()` do not proxy WebSockets. Since `__Host-innovanta_session` is host-locked to the Vercel domain (`SameSite=Lax`), browsers do **not** attach the Vercel session cookie on cross-origin requests to Render — causing `RealtimeGateway.handleConnection` to disconnect the socket (`client.disconnect(true)`).
- **Impact:** Live chat (`message:new`) and live notifications (`notification:new`) degrade to manual refresh/polling in split-origin Vercel+Render deployments until fixed (e.g., short-lived signed/scoped realtime handshake token fetched via `/api/v1` or unified domain reverse proxy).

### B. Full-Text & Trigram Index Utilization Gap (`SearchService`)
- Migration `20261127030000_prod_005_fts_trgm_search/migration.sql` creates `pg_trgm` and GIN `to_tsvector` + `gin_trgm_ops` indexes on `Profile`, `Idea`, `Project`, `Opportunity`, `Organization`.
- However, `apps/api/src/search/search.service.ts:39-148` uses Prisma `contains` (`ILIKE '%...%'` with `mode: 'insensitive'`), so queries do not leverage the PostgreSQL GIN `to_tsvector` FTS indexes yet. Acceptable at early beta volume, queued for optimization in `v0.2.0`.

### C. `render.yaml` Build Filter Fix (Applied in `INNO-P0-001`)
- Updated `render.yaml:11-21` to include `packages/api-contracts/**` alongside `apps/api/**`, `packages/config/**`, `packages/types/**`, and `packages/validators/**` so shared contract changes trigger Render backend rebuilds cleanly. Validated with Python `pyyaml`.
- Remaining Render note: `apps/api/Dockerfile:41` runs `prisma migrate deploy` on container startup before `node apps/api/dist/main.js` (necessary because Render Free services prohibit `preDeployCommand`).
