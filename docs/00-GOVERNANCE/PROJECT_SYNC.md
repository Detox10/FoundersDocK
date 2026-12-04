# INNOVANTA 2.0 — Project Sync & Master Governance Baseline

> **Last Synchronized:** 2026-12-05 (Task `INNO-P0-002`, branch `release/v0.1.0-beta.1`)
> **Single Source of Truth:** All implementation agents and reviewers MUST read this file before starting work on `innovanta-monorepo/`.

## 1. Release Context
- **Target Release:** `v0.1.0-beta.1` (Launch Gate: Controlled Public Beta)
- **Repository:** `https://github.com/Detox10/innovanta-2.0.git`
- **Active Branch:** `release/v0.1.0-beta.1` (branched cleanly from `main` @ `c41eef8`)
- **Primary Runtimes & Verified Manifest Versions:**
  - Frontend (`apps/web`): `next@15.5.29`, `react@19.0.0`, `react-dom@19.0.0`, `tailwindcss@3.4.17`, `framer-motion@14.14.0`, `lucide-react@0.468.0`, `socket.io-client@4.8.1`
  - API (`apps/api`): `@nestjs/core@10.4.15`, `@nestjs/platform-express@10.4.15`, `@nestjs/websockets@10.4.15`, `@nestjs/throttler@6.2.1`, `prisma@5.22.0` / `@prisma/client@5.22.0`, `argon2@0.41.1`, `helmet@8.0.0`, `socket.io@4.8.1`, `@socket.io/redis-adapter@8.3.0`, `ioredis@5.4.2`, `bullmq@5.34.3`
  - Worker (`apps/worker`): `bullmq@5.34.3`, `ioredis@5.4.2` (`StubEmailTransport` default)
  - Shared Packages (`packages/*`): `@innovanta/api-contracts`, `@innovanta/config`, `@innovanta/types`, `@innovanta/ui`, `@innovanta/validators` (`zod@3.24.1`)
  - Tooling: `node@22.x` engine, `pnpm@11.24.0`, `typescript@5.7.2`, `turbo@2.3.3`, `vitest@3.2.6`, `@playwright/test@1.49.1`

## 2. Implemented vs. Deferred Inventory
- **Implemented & Unit-Tested Domains:** Auth (register/login/logout/me/sessions/change-password + honest beta password-recovery card), Profiles (`PUBLIC`/`CONNECTIONS`/`PRIVATE`), Ideas & Comments, Discover & Search (`contains` query fallback), Connections (canonical pair transactions), Projects / Tasks / Milestones, Opportunities & Applications, Messaging (REST + Socket.IO + Outbox), Notifications, Showcase + Feedback, Organizations (`INNO-P0-002` also froze beta nav to exclude `/mentors` & `/moderation` while preserving `v0.2.0` preview notices on direct visits).
- **Remaining Beta P0 Gaps (`INNO-P0-003` & `INNO-P0-004`):**
  - Searchable user pickers on `/messages` and `/workspace` (replacing manual UUID inputs) + `<90s` guided post-signup onboarding flow on `/auth` (`INNO-P0-003`).
  - Cross-origin Socket.IO session auth on Vercel (`/api/v1` proxy) → Render (`/realtime`), full authenticated E2E + live DB/production verification, and release evidence pack (`INNO-P0-004`).
- **Explicitly Deferred (`v0.2.0+`):** Mentorship (`/mentors`) role flow, Moderation (`/moderation`) contextual reporting UI, Validation Lab & Proof-of-Impact models/UI, S3 file upload endpoints (`MATCHES=0` in `src/`), Render paid background worker (`innovanta-worker` commented out in `render.yaml`), automated password-reset email delivery (`StubEmailTransport`).

## 3. Mandatory Engineering Rules
1. Zero fake/synthetic data, zero silent error swallowing, zero leaked secrets in code, logs, or docs.
2. Operate inside `innovanta-monorepo/` only; keep parent folder `../` governance docs untouched.
3. Security fixes via `pnpm` overrides belong in `pnpm-workspace.yaml` (`overrides:`), as `pnpm@11.24.0` ignores `package.json -> pnpm.overrides`.
4. Never claim live production endpoints or GitHub Actions runs are verified unless directly queried without TLS/auth errors (`NOT VERIFIED` otherwise).

## 4. Current Verified Release Blockers
- **`INNO-P0-003`:** Implement searchable people/collaborator selectors for `/messages` and `/workspace` (removing manual UUID entry) and add `<90s` guided post-signup onboarding on `/auth`.
- **`INNO-P0-004`:** Fix cross-origin Realtime (`Vercel` → `Render`) Socket.IO session handshake, run Playwright E2E + live PG/Redis + live Vercel/Render probes on `release/v0.1.0-beta.1`, verify CI green & secret/DB password rotation hygiene, and assemble release evidence pack.

## 5. AI Session Protocol
1. Check `git status --short --branch` and read `docs/00-GOVERNANCE/PROJECT_SYNC.md` + `TASKS.md`.
2. Execute only the assigned task scope on the authorized branch (`release/v0.1.0-beta.1`).
3. Re-run `typecheck`, `@innovanta/ui`, `@innovanta/api`, `@innovanta/worker`, `pnpm audit --audit-level=critical`, and app builds after final edits.
4. Report exact commands, pass/fail counts, `NOT VERIFIED` items, and `git diff --stat`.
