# INNOVANTA 2.0 — Beta Launch Release Readiness (`v0.1.0-beta.1`)

> **Current Gate Verdict:** **AUTOMATED CODE GATES PASSED (`INNO-P0-001..004`); PENDING FOUNDER / LIVE ENVIRONMENT VERIFICATION** (`live-db.spec.ts` & `app.e2e.spec.ts` unverified locally without Docker; live Vercel/Render rollout & Neon credential rotation checks pending founder sign-off).

| Release Gate | Owner Task | Current Status | Evidence / Exact Condition |
| :--- | :--- | :---: | :--- |
| Clean Release Branch & Neon Scratch Isolation | `INNO-P0-001` | **PASS** | `release/v0.1.0-beta.1` branched cleanly from `main` (`c41eef8`); Neon scratch stashed (`pre-beta-neon-scratch-backup`); `.neon/` git-ignored. |
| Dependency Security Gate (`critical = 0`) | `INNO-P0-001` / `004` | **PASS** | `pnpm audit --audit-level=critical` exited `0` (`0 critical`, `9 high`, `23 moderate`, `6 low`, `38` total). |
| Beta Nav Scope Freeze & Public Error UX | `INNO-P0-002` | **PASS** | `/mentors` & `/moderation` hidden from beta nav with `v0.2.0` preview notices; `/opportunities` severity bug & `<ApiErrorBanner />` fixed; `ShellPlaceholderView.tsx` deleted. |
| Searchable `<UserPicker />` & `<90s` Onboarding | `INNO-P0-003` | **PASS** | Zero raw UUID inputs in `/messages` & `/workspace`; `/onboarding` implemented + post-register `/auth` redirect. |
| Cross-Origin Realtime Single-Use Ticket Auth | `INNO-P0-004` | **PASS** | `POST /api/v1/auth/realtime-token` + `RealtimeTicketService` (`30s` SHA-256 single-use) + `RealtimeGateway` `handshake.auth.token` + frontend `auth` callback (`62/62` API tests). |
| Typecheck, Unit Tests & Production Builds | `INNO-P0-004` | **PASS** | `turbo run typecheck` (`7/7`), `@innovanta/ui` (`4/4`), `@innovanta/api` (`62/62`), `@innovanta/worker` (`4/4`), `api`/`web`/`worker` builds all exited `0`. |
| Playwright Responsive / Dock Smoke (`1280x800` & `390x844`) | `INNO-P0-004` | **PASS** | `e2e/ui-responsive.spec.ts` verified against built `@innovanta/web` (including `/onboarding` desktop/mobile zero overflow). |
| Clean Source Archive & Zero-Secret Check | `INNO-P0-004` | **PASS** | `..\INNOVANTA-2.0-v0.1.0-beta.1-source.zip` exported via `git archive` with SHA-256 checksum & zero `.env` / `node_modules` / `.next`. |
| Live PostgreSQL (`live-db.spec.ts`) & Full `app.e2e.spec.ts` | Founder / Staging | **NOT VERIFIED** | Local Docker Desktop daemon unavailable (`npipe:////./pipe/dockerDesktopLinuxEngine` unreachable). Must run on Docker-enabled CI/staging host. |
| Live Vercel + Render Runtime, Proxy & CI Checks | Founder / Ops | **PENDING FOUNDER / LIVE VERIFICATION** | Sandbox TLS root error (`SEC_E_UNTRUSTED_ROOT` / `x509`) blocked live probes; requires post-deploy verification of live Vercel `/api/v1` proxy, Render `/realtime`, and GitHub Actions CI. |
| Production Secret & Neon DB Password Rotation Hygiene | Founder / Ops | **PENDING FOUNDER SIGN-OFF** | Confirm Neon PostgreSQL password, `REDIS_URL`, `SESSION_SECRET` (`>=32` chars), and `WEB_ORIGIN` match Render/Vercel runtime configs before final promotion. |
