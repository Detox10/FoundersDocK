# INNOVANTA 2.0 — Technical & Architecture Audit (`INNO-AUD-001` / `INNO-P0-001`)

## 1. Runtime & Package Architecture
- **Web (`apps/web`):** Next.js `15.5.29` App Router, React `19.0.0`, 14 page routes, 0 Next.js API routes. Optional same-origin API rewrite `/api/v1/:path*` → `${API_INTERNAL_URL}/api/v1/:path*` (`apps/web/next.config.mjs:10-18`).
- **API (`apps/api`):** NestJS `10.4.15` modular monolith (`AppModule` importing 19 modules, adding `ValidationModule`), `/api/v1` global prefix (`main.ts:21`), Zod validation via `ZodValidationPipe`, standardized error envelopes via `ApiExceptionFilter`.
- **Database (`apps/api/prisma/schema.prisma`):** PostgreSQL 16 + Prisma `5.22.0` (`binaryTargets = ["native", "linux-musl-openssl-3.0.x"]`), `30` models across `6` additive migrations (`20261205000000_v020_validation_lab_proof_of_impact` adds `TestCampaign`, `TestMission`, `TestSubmission`, `ImprovementRecord`, and `ReputationEvent`).
- **Worker (`apps/worker`):** BullMQ `5.34.3` + `ioredis@5.4.2` (`outbox-relay`, `maintenance`, `email-delivery` with `StubEmailTransport`), currently **commented out** in `render.yaml:36-49` due to Render `$0` Free tier constraints (no free background worker instances).

## 2. Critical Architectural Findings

### A. Cross-Origin Socket.IO Auth (`Vercel` → `Render`) — Fixed via Single-Use Handshake Tickets (`INNO-P0-004`)
- **Cookie Settings (`apps/api/src/auth/auth.constants.ts:1-69`):** In `NODE_ENV=production`, session cookie name is `__Host-innovanta_session` with `Path=/; HttpOnly; SameSite=Lax; Secure` and **no `Domain` attribute**.
- **REST Path:** `apps/web` uses `NEXT_PUBLIC_API_URL="/api/v1"` + `API_INTERNAL_URL="https://innovanta-api.onrender.com"`, keeping REST calls same-origin on `innovanta-2-0.vercel.app`.
- **Cross-Origin WebSocket Handshake Flow (`INNO-P0-004`):**
  1. `apps/web/src/lib/realtime.ts` runs Socket.IO's `auth` callback to call `POST /api/v1/auth/realtime-token` via `apiFetch` (same-origin cookie + `X-CSRF-Token`).
  2. `RealtimeTicketService` (`apps/api/src/auth/realtime-ticket.service.ts`) generates a 32-byte random hex token, hashes it with SHA-256, and stores `{ userId, sessionId }` under `realtime:ticket:<sha256>` (`30s` TTL) in Redis (`ioredis`) with a bounded in-memory `Map` fallback (`MAX_MEMORY_TICKETS = 10_000`).
  3. `apps/web` passes `{ token }` ONLY in `socket.handshake.auth.token` to `${NEXT_PUBLIC_REALTIME_URL}/realtime`; on `401` it disables reconnect and disconnects cleanly.
  4. `RealtimeGateway.handleConnection` enforces strict `WEB_ORIGIN` first, supports same-origin cookies as Path 1, and otherwise atomically consumes `handshake.auth.token` (explicitly ignoring `handshake.query.token`) via `GETDEL`/`MULTI` + verifies the backing `Session` is active (`revokedAt === null`, unexpired) via `AuthService.authenticateSessionById`.
- **Note:** Live cross-origin Vercel→Render WebSocket connectivity still awaits production deployment verification (`NOT VERIFIED` locally due to sandbox TLS cert chain).

### B. Full-Text & Trigram Index Utilization Gap (`SearchService`)
- Migration `20261127030000_prod_005_fts_trgm_search/migration.sql` creates `pg_trgm` and GIN `to_tsvector` + `gin_trgm_ops` indexes on `Profile`, `Idea`, `Project`, `Opportunity`, `Organization`.
- However, `apps/api/src/search/search.service.ts:39-148` uses Prisma `contains` (`ILIKE '%...%'` with `mode: 'insensitive'`), so queries do not leverage the PostgreSQL GIN `to_tsvector` FTS indexes yet. Acceptable at early beta volume, queued for optimization in `v0.2.0`.

### C. `render.yaml` Build Filter Fix (Applied in `INNO-P0-001`)
- Updated `render.yaml:11-21` to include `packages/api-contracts/**` alongside `apps/api/**`, `packages/config/**`, `packages/types/**`, and `packages/validators/**` so shared contract changes trigger Render backend rebuilds cleanly. Validated with Python `pyyaml`.
- Remaining Render note: `apps/api/Dockerfile:41` runs `prisma migrate deploy` on container startup before `node apps/api/dist/main.js` (necessary because Render Free services prohibit `preDeployCommand`).

### D. Validation Lab & Proof-of-Impact Graph Architecture (`INNO-UPG-003`)
- Cleanly isolated from `Project` / `Task` via 5 dedicated relational models (`TestCampaign` -> `TestMission` -> `TestSubmission` -> `ImprovementRecord` -> `ReputationEvent`) tracing `PROJECT -> CAMPAIGN -> MISSION -> SUBMISSION -> VERIFIED REVIEW / SHIPPED IMPROVEMENT`.
- Database-level uniqueness guards (`@@unique([missionId, testerId])`, `@@unique([submissionId, type])`, `@@unique([improvementId, type])`) enforce duplicate-submission and reputation double-award protection at the PostgreSQL index layer.
