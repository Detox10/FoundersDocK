# INNOVANTA 2.0 — Project Sync & Master Governance Baseline

> **Last Synchronized:** 2026-12-05 (Task `INNO-P0-001`, branch `release/v0.1.0-beta.1`)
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
- **Implemented & Unit-Tested Domains:** Auth (register/login/logout/me/sessions/change-password), Profiles (`PUBLIC`/`CONNECTIONS`/`PRIVATE`), Ideas & Comments, Discover & Search (`contains` query fallback), Connections (canonical pair transactions), Projects / Tasks / Milestones, Opportunities & Applications, Messaging (REST + Socket.IO + Outbox), Notifications, Showcase + Feedback, Mentorship, Organizations, Moderation Reports + AuditLog.
- **Incomplete / Friction Gaps (Beta P0 Target):**
  - Cross-origin Socket.IO cookie mismatch on Vercel (`/api/v1` proxy) → Render (`/realtime`).
  - Manual raw UUID inputs in `/mentors`, `/messages`, `/workspace`, and `/moderation` (plus missing UI flow to grant `MENTOR` role).
  - `/auth` post-signup performs zero onboarding redirect or first-action guidance; `requestPasswordReset` issues DB token with no email delivery transport wired.
  - `/opportunities` renders errors inside `StateNotice kind="success"`; `/feed`, `/discover`, `/showcase`, `/opportunities` omit `<ApiErrorBanner />`.
  - Mobile `390px` form row wrapping risks & unused `ShellPlaceholderView.tsx` legacy component.
- **Explicitly Deferred (`v0.2.0+`):** Validation Lab & Proof-of-Impact models/UI, S3 file upload endpoints (`MATCHES=0` in `src/`), Render paid background worker (`innovanta-worker` commented out in `render.yaml`).

## 3. Mandatory Engineering Rules
1. Zero fake/synthetic data, zero silent error swallowing, zero leaked secrets in code, logs, or docs.
2. Operate inside `innovanta-monorepo/` only; keep parent folder `../` governance docs untouched.
3. Security fixes via `pnpm` overrides belong in `pnpm-workspace.yaml` (`overrides:`), as `pnpm@11.24.0` ignores `package.json -> pnpm.overrides`.
4. Never claim live production endpoints or GitHub Actions runs are verified unless directly queried without TLS/auth errors (`NOT VERIFIED` otherwise).

## 4. Current Verified Release Blockers
- **`INNO-P0-002`:** Fix cross-origin Realtime auth (`Vercel` → `Render` WebSocket session handshake) or disable unauthenticated realtime degradation UX cleanly, plus fix `requestPasswordReset` communication/UX.
- **`INNO-P0-003`:** Remove raw UUID inputs in `/mentors`, `/messages`, `/workspace`, `/moderation`, fix `/opportunities` `StateNotice` severity bug + `<ApiErrorBanner />` coverage, add `/auth` post-signup onboarding guidance, remove dead `ShellPlaceholderView.tsx`, and fix `390px` mobile flex wrapping.
- **`INNO-P0-004`:** Live production verification against `https://innovanta-2-0.vercel.app` and `https://innovanta-api.onrender.com` (health, proxy `/api/v1/health/ready`, CORS, cookie/auth flow, CI workflow green on `release/v0.1.0-beta.1`, Neon DB password rotation confirmation if shared).

## 5. AI Session Protocol
1. Check `git status --short --branch` and read `docs/00-GOVERNANCE/PROJECT_SYNC.md` + `TASKS.md`.
2. Execute only the assigned task scope on the authorized branch (`release/v0.1.0-beta.1`).
3. Re-run `typecheck`, `@innovanta/ui`, `@innovanta/api`, `@innovanta/worker`, `pnpm audit --audit-level=critical`, and app builds after final edits.
4. Report exact commands, pass/fail counts, `NOT VERIFIED` items, and `git diff --stat`.
