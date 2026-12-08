# FoundersDocK (formerly INNOVANTA 2.0) — Project Sync & Master Governance Baseline

> **Last Synchronized:** 2026-12-08 (Task `FDK-REL-003` — **FoundersDocK `v0.3.0`** certified & merged into `main`)
> **Single Source of Truth:** All implementation agents and reviewers MUST read this file before starting work on `innovanta-monorepo/`.

## 1. Release Context
- **Current Release (`main`):** `v0.3.0` — **FoundersDocK** (Orbital Navigation Hub & Plain-English `<InfoTooltip />`, Bento Polish & GPU Spring Motion, Shareable Validation Reports & `0–100` Readiness Score, HMAC-SHA256 Proof Seals & Smart Triage, Give-to-Get Credits & Verified Referrals, Hackathon/E-Cell Cohorts & Public Judge Leaderboard, Fast OWASP Argon2id Auth + Duplicate-Email Recovery, and PKCE Google / Read-Only GitHub OAuth 2.0 + 1-Click GitHub Repo Sync; immutable backups preserved on `backup/ui-v0.2.0-bento` `22b9004`, tag `ui-backup-v0.2.0` `74cf9a3`, and `release/v0.1.0-beta.1` `f0a4394`).
- **Repository:** `https://github.com/Detox10/innovanta-2.0.git`
- **Active Branch:** `main` (merged from `feat/v0.3-focused-ux-lasso`, annotated tag `v0.3.0`)
- **Primary Runtimes & Verified Manifest Versions:**
  - Frontend (`apps/web`): `next@15.5.29`, `react@19.0.0`, `react-dom@19.0.0`, `tailwindcss@3.4.17`, `framer-motion@14.14.0`, `lucide-react@0.468.0`, `socket.io-client@4.8.1`
  - API (`apps/api`): `@nestjs/core@10.4.15`, `@nestjs/platform-express@10.4.15`, `@nestjs/websockets@10.4.15`, `@nestjs/throttler@6.2.1`, `prisma@5.22.0` / `@prisma/client@5.22.0`, `argon2@0.41.1`, `helmet@8.0.0`, `socket.io@4.8.1`, `@socket.io/redis-adapter@8.3.0`, `ioredis@5.4.2`, `bullmq@5.34.3`
  - Worker (`apps/worker`): `bullmq@5.34.3`, `ioredis@5.4.2` (`StubEmailTransport` default)
  - Shared Packages (`packages/*`): `@innovanta/api-contracts`, `@innovanta/config`, `@innovanta/types`, `@innovanta/ui`, `@innovanta/validators` (`zod@3.24.1`)
  - Tooling: `node@22.x` engine, `pnpm@11.24.0`, `typescript@5.7.2`, `turbo@2.3.3`, `vitest@3.2.6`, `@playwright/test@1.49.1`

## 2. Implemented vs. Deferred Inventory
- **Implemented & Unit-Tested Domains:** Auth (register/login/logout/me/sessions/change-password + `/onboarding` redirect + honest beta password-recovery card + `POST /auth/realtime-token`), Guided `<90s` Onboarding (`/onboarding`), Profiles (`PUBLIC`/`CONNECTIONS`/`PRIVATE` + `/u/[username]`), Ideas & Comments, Discover & Search (`contains` query fallback), Connections (canonical pair transactions), Projects / Tasks / Milestones (with `<UserPicker />` collaborator invite), **Validation Lab & Proof-of-Impact Graph** (`30` Prisma models across `6` migrations; `/api/v1/validation/*`; `/validate` UI + live impact cards on `/profile` & `/u/[username]`), Opportunities & Applications, Messaging (REST + `<UserPicker />` + cross-origin single-use ticket & cookie Socket.IO + Outbox), Notifications, Showcase + Feedback, Organizations (`INNO-P0-002` froze beta nav to exclude `/mentors` & `/moderation` while preserving `v0.2.0` preview notices on direct visits).
- **Remaining Manual / External Verification Gates (Post-Commit):**
  - Live production Vercel + Render deployment rollout + `/api/v1` proxy/WebSocket smoke test, Neon DB migration & credential rotation confirmation, and CTO / Founder Go/No-Go sign-off (`INNO-UPG-004` certified full-stack localhost PG 16 + Redis 7 + `:3000`/`:4000` E2E cleanly; see `docs/05-TESTING/QA_REPORT.md`).
- **Explicitly Deferred (`v0.2.0+`):** Mentorship (`/mentors`) role flow, Moderation (`/moderation`) contextual reporting UI, Validation Lab & Proof-of-Impact models/UI, S3 file upload endpoints (`MATCHES=0` in `src/`), Render paid background worker (`innovanta-worker` commented out in `render.yaml`), automated password-reset email delivery (`StubEmailTransport`).

## 3. Mandatory Engineering Rules
1. Zero fake/synthetic data, zero silent error swallowing, zero leaked secrets in code, logs, or docs.
2. Operate inside `innovanta-monorepo/` only; keep parent folder `../` governance docs untouched.
3. Security fixes via `pnpm` overrides belong in `pnpm-workspace.yaml` (`overrides:`), as `pnpm@11.24.0` ignores `package.json -> pnpm.overrides`.
4. Never claim live production endpoints or GitHub Actions runs are verified unless directly queried without TLS/auth errors (`NOT VERIFIED` otherwise).

## 4. Current Verified Release Blockers
- **Automated Code Gates (`INNO-P0-001..004`):** Resolved locally on `release/v0.1.0-beta.1` (`0` criticals, `7/7` typecheck, `4/4` UI, `62/62` API, `4/4` Worker, `3/3` production builds, `1/1` Playwright responsive smoke).
- **Manual / Environment Verification Gates Remaining Before Production Cutover:**
  1. Founder check confirming Neon PostgreSQL / Upstash Redis / Render `SESSION_SECRET` credential rotation & env alignment (`WEB_ORIGIN`, `API_INTERNAL_URL`, `NEXT_PUBLIC_REALTIME_URL`).
  2. Deploy `release/v0.1.0-beta.1` (once merged/approved) and verify live Vercel + Render HTTP health, `/api/v1/auth/realtime-token`, cross-origin Socket.IO upgrade, and GitHub Actions CI green.
  3. Final CTO & Founder Go/No-Go sign-off.

## 5. AI Session Protocol
1. Check `git status --short --branch` and read `docs/00-GOVERNANCE/PROJECT_SYNC.md` + `TASKS.md`.
2. Execute only the assigned task scope on the authorized branch (`release/v0.1.0-beta.1`).
3. Re-run `typecheck`, `@innovanta/ui`, `@innovanta/api`, `@innovanta/worker`, `pnpm audit --audit-level=critical`, and app builds after final edits.
4. Report exact commands, pass/fail counts, `NOT VERIFIED` items, and `git diff --stat`.
