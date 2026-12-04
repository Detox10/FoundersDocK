# INNOVANTA 2.0 — Beta Launch Release Readiness (`v0.1.0-beta.1`)

> **Current Gate Verdict:** **NO-GO for unrestricted public beta until `INNO-P0-002`, `INNO-P0-003`, `INNO-P0-004`, and live production endpoint checks pass.** (`INNO-P0-001` dependency/branch/docs blockers are resolved locally on `release/v0.1.0-beta.1`.)

| Release Gate | Owner Task | Current Status | Evidence / Exact Condition |
| :--- | :--- | :---: | :--- |
| Clean Release Branch & Neon Scratch Isolation | `INNO-P0-001` | **PASS** | Branched `release/v0.1.0-beta.1` from `main` (`c41eef8`); `@neon/*`, `hello.ts`, `neon.ts` stashed (`pre-beta-neon-scratch-backup`); `.neon/` git-ignored. |
| Dependency Security Gate (`critical = 0`) | `INNO-P0-001` | **PASS** | `pnpm audit --audit-level=critical` exited `0` (`0 critical`, `9 high`, `23 moderate`, `6 low`, `38` total after `pnpm-workspace.yaml` overrides). |
| Typecheck & Automated Unit/Security Suites | `INNO-P0-001` | **PASS** | `turbo run typecheck` (`7/7`), `@innovanta/ui` (`4/4`), `@innovanta/api` (`59/59`, in-memory DB double), `@innovanta/worker` (`4/4`). |
| Production App Builds (API, Web, Worker) | `INNO-P0-001` | **PASS** | Verified in `INNO-P0-001` post-override build run (see verification summary). |
| Render Blueprint & `README.md` Reconciliation | `INNO-P0-001` | **PASS** | `render.yaml` includes `packages/api-contracts/**` (`pyyaml` validated); stale `0 critical advisories` badge replaced. |
| Cross-Origin Realtime Auth & Password Reset | `INNO-P0-002` | **BLOCKER (OPEN)** | Vercel→Render Socket.IO handshake cannot transmit host-locked Vercel `__Host-innovanta_session` cookie; password reset issues DB token with no email delivery. |
| Beta UX Polish (No Raw UUID Forms / Onboarding) | `INNO-P0-003` | **BLOCKER (OPEN)** | Raw UUID inputs in `/mentors`, `/messages`, `/workspace`, `/moderation`; `/opportunities` `StateNotice kind="success"` bug; zero post-signup onboarding flow; `390px` mobile flex-wrap polish. |
| GitHub Actions Remote CI Status (`gh run list`) | `INNO-P0-004` | **NOT VERIFIED** | Sandbox TLS error (`x509: certificate signed by unknown authority`) prevented live `gh` API verification. |
| Live Vercel + Render Runtime & Proxy Probes | `INNO-P0-004` | **NOT VERIFIED** | All 6 live HTTP probes failed sandbox root cert check (`SEC_E_UNTRUSTED_ROOT`); requires clean host verification + authenticated smoke test on `v0.1.0-beta.1`. |
| Live PostgreSQL 16 (`live-db.spec.ts`) & Playwright E2E | `INNO-P0-004` | **NOT VERIFIED** | Not executed in `INNO-P0-001`; must pass against target staging/prod DB + services before launch sign-off. |
| Operational Secret / DB Password Rotation Check | `INNO-P0-004` | **OPEN** | Confirm Render `DATABASE_URL`, `REDIS_URL`, `SESSION_SECRET`, and `WEB_ORIGIN` and Vercel `API_INTERNAL_URL` / `NEXT_PUBLIC_REALTIME_URL` values match production security hygiene. |
