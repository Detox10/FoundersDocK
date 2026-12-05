# INNOVANTA 2.0 — Localhost Full-Stack QA Report (`INNO-UPG-004`)

> **Date:** 2026-12-05
> **Branch:** `feat/v0.2-ui-validation-mvp`
> **Target Environment:** Local Docker PostgreSQL 16 + Redis 7 (`docker-compose.yml`), built `@innovanta/api` (`http://localhost:4000`), built `@innovanta/web` (`http://localhost:3000`, `API_INTERNAL_URL=http://localhost:4000`, `NEXT_PUBLIC_API_URL=/api/v1`, `NEXT_PUBLIC_REALTIME_URL=http://localhost:4000`).

---

## 1. Local Docker & PostgreSQL 16 Migration Verification
- **Docker Services (`docker compose up -d --wait`):**
  - `innovanta_postgres_dev` (`postgres:16-alpine`, `0.0.0.0:5432->5432/tcp`): **Up (healthy)**
  - `innovanta_redis_dev` (`redis:7-alpine`, `0.0.0.0:6379->6379/tcp`): **Up (healthy)**
- **Prisma Migrations (`pnpm --filter @innovanta/api exec prisma migrate deploy`):**
  - Applied all **6** migrations cleanly against local `postgresql://postgres:postgres_dev_only@localhost:5432/innovanta`:
    1. `20261127000000_init_prod_002`
    2. `20261127010000_prod_003_auth_security`
    3. `20261127020000_prod_004_workflows`
    4. `20261127030000_prod_005_fts_trgm_search`
    5. `20261127040000_prod_006_outbox_realtime`
    6. `20261205000000_v020_validation_lab_proof_of_impact`
  - Post-check `prisma migrate status`: `6 migrations found in prisma/migrations`, `Database schema is up to date!`.

## 2. Live Database & Redis Integration Suite (`apps/api/test/live-db.spec.ts`)
- **Command:** `RUN_LIVE_DB_TESTS=1 node node_modules/vitest/vitest.mjs run test/live-db.spec.ts --pool=forks --poolOptions.forks.singleFork`
- **Result:** **1/1 file, 2/2 tests passed** (`Duration: 9.08s`):
  1. Concurrent `A->B` & `B->A` connection race yields 1 PostgreSQL row (`[201, 409]`), workflows, IDOR `403`, Outbox events, and `EXPLAIN ANALYZE` FTS query (`2681ms`).
  2. `v020_validation_lab_proof_of_impact` relational lifecycle (`TestCampaign`, `TestMission`, `TestSubmission`, `ImprovementRecord`, `ReputationEvent`) + real PostgreSQL `P2002` unique constraint rejection on `@@unique([missionId, testerId])` and `@@unique([submissionId, type])` (`344ms`, cleaned up in `finally`).

## 3. Localhost Health Probes (`:4000` & `:3000`)
- `GET http://localhost:4000/api/v1/health/live` -> `200` `{"status":"ok","service":"innovanta-api"}`
- `GET http://localhost:4000/api/v1/health/ready` -> `200` `{"status":"ready","service":"innovanta-api","database":"connected"}`
- `GET http://localhost:3000/api/v1/health/ready` -> `200` `{"status":"ready","service":"innovanta-api","database":"connected"}` (proving Next.js same-origin rewrite `/api/v1/*` -> `:4000`)

## 4. Full-Stack Two-User Playwright E2E & Responsive Certification
- **Command:** `pnpm exec playwright test e2e/app.e2e.spec.ts e2e/ui-responsive.spec.ts --workers=1` against `http://localhost:3000`
- **Result:** **2/2 passed** (`42.5s` total):
  - `e2e/app.e2e.spec.ts` (**1/1 passed**, `31.7s`):
    - Two-user `/auth` -> `/onboarding` setup (`@username` + `TypeScript` skill persist).
    - Upgraded `/feed` composer toggle + idea publish + segmented activity tabs.
    - Upgraded `/workspace` project creation, `<UserPicker />` member invite (`Team members (2)`), Milestone completion (`100% complete`), and Task Board status progression (`Start` -> `Review`).
    - Validation Lab (`/validate`): Founder launches & publishes campaign on founder-only project; independent tester starts at `0 Rep`, submits `HIGH` severity findings; Founder verifies `Mark Helpful (+10 Rep)` + logs shipped improvement linked to submission; Tester confirms `Retest (+5 Rep)`.
    - Verified **`15 Rep`** (`+10` + `+5`) and traceable project impact history on BOTH `/profile` and public `/u/<handleB>`, with **0** private email addresses in rendered DOM.
    - Realtime Messaging (`/messages`): verified Socket.IO **`Live`** status on both User A and User B via `POST /api/v1/auth/realtime-token`, `<UserPicker />` conversation start, and live message visibility.
    - Verified `/discover` & `/showcase` load cleanly; `serverErrors = []` (`0` HTTP 500s) and `pageErrors = []` (`0` uncaught JS errors).
  - `e2e/ui-responsive.spec.ts` (**1/1 passed**, `5.7s`): verified desktop (`1280x800`) and mobile (`390x844`) zero horizontal overflow across `/`, `/feed`, `/onboarding`, `/discover`, `/validate`, `/workspace`, `/showcase`, `/profile`, and `/messages`.

## 5. Real Bug Caught & Fixed During Localhost E2E
- **`apps/web/src/components/UserPicker.tsx` (`selectUser`):** Selecting a user in `mode="multiple"` (used on `/messages`) reset `query` to `''` while leaving `open = true`, causing the floating builder search dropdown to stay open directly on top of the `"Create conversation"` submit button and intercept clicks. Fixed by calling `setOpen(false)` on selection across both `single` and `multiple` modes, rebuilt `@innovanta/web`, and re-verified green E2E.

## 6. QA Screenshots Captured (`test-results/v02-qa/`, gitignored)
- `landing-desktop-1280x800.png`, `landing-mobile-390x844.png`
- `feed-desktop-1280x800.png`, `feed-mobile-390x844.png`
- `discover-desktop-1280x800.png`, `discover-mobile-390x844.png`
- `validate-desktop-1280x800.png`, `validate-mobile-390x844.png`
- `workspace-desktop-1280x800.png`, `workspace-mobile-390x844.png`
- `profile-desktop-1280x800.png`, `profile-mobile-390x844.png`
- `messages-desktop-1280x800.png`, `messages-mobile-390x844.png`

## 7. Final Static & Unit Gates
- `pnpm audit --audit-level=critical`: **0** critical (`39` total: `6` low, `24` moderate, `9` high)
- `pnpm exec turbo run typecheck --concurrency=1`: **7/7** packages passed
- `@innovanta/ui test`: **1/1** file, **4/4** tests passed
- `@innovanta/api test -- --maxWorkers=1`: **25/25** files, **68/68** tests passed
- `@innovanta/worker test`: **1/1** file, **4/4** tests passed
