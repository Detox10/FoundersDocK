# INNOVANTA 2.0 — Project Current State Snapshot

- **Timestamp:** 2026-12-05 (Task `INNO-P0-001`)
- **Git Branch & Origin:** `release/v0.1.0-beta.1` (from `main` @ `c41eef8`; remote `origin = https://github.com/Detox10/innovanta-2.0.git`)
- **Stash Preserved:** `stash@{0}: On main: pre-beta-neon-scratch-backup` (holds `.gitignore`, `package.json` `@neon/config`/`@neon/env`, `pnpm-lock.yaml`, `hello.ts`, `neon.ts`)
- **Env Hygiene:** `.env`, `apps/api/.env`, `apps/web/.env`, `apps/worker/.env` are absent locally and git-ignored (`.gitignore:14:.env`, `.gitignore:38:.neon`); zero tracked `.env` secret files.

## Frontend Route Inventory (`apps/web/src/app/`)
- **Layouts (2):** `layout.tsx`, `(shell)/layout.tsx`
- **Pages (15):** `/`, `/auth`, `/discover`, `/feed`, `/mentors`, `/messages`, `/moderation`, `/network`, `/notifications`, `/onboarding`, `/opportunities`, `/organizations`, `/profile`, `/showcase`, `/workspace`
- **API Route Handlers (`route.ts`):** `0` (REST proxying handled via `next.config.mjs` `rewrites()` when `API_INTERNAL_URL` is configured)

## Database & Migrations (`apps/api/prisma/`)
- **Schema (`schema.prisma`):** 25 Prisma models (`User`, `Session`, `PasswordResetToken`, `Profile`, `Idea`, `IdeaComment`, `ConnectionRequest`, `Project`, `Milestone`, `ProjectMember`, `Task`, `Opportunity`, `OpportunityApplication`, `Conversation`, `ConversationMember`, `Message`, `Notification`, `ModerationReport`, `AuditLog`, `Showcase`, `ShowcaseFeedback`, `MentorshipSession`, `Organization`, `OrganizationMember`, `OutboxEvent`), `binaryTargets = ["native", "linux-musl-openssl-3.0.x"]`.
- **Migrations (5):**
  1. `20261127000000_init_prod_002`
  2. `20261127010000_prod_003_auth_security`
  3. `20261127020000_prod_004_workflows`
  4. `20261127030000_prod_005_fts_trgm_search`
  5. `20261127040000_prod_006_outbox_realtime`

## Verification & External Status
- **GitHub Actions CLI (`gh run list`):** `NOT VERIFIED` in this local sandbox (`tls: failed to verify certificate: x509: certificate signed by unknown authority`).
- **Live Production Probes (`innovanta-2-0.vercel.app` & `innovanta-api.onrender.com`):** `NOT VERIFIED` in this local sandbox (`curl (60) schannel: SEC_E_UNTRUSTED_ROOT (0x80090325)` on all 6 endpoints).
- **Live PostgreSQL (`live-db.spec.ts`) & Playwright E2E (`e2e/*.spec.ts`):** `NOT VERIFIED` in this task (not executed without running DB/Redis/app servers).
