# INNOVANTA 2.0 — Release Notes (`v0.1.0-beta.1`)

- **Release Tag / Branch:** `v0.1.0-beta.1` (`release/v0.1.0-beta.1`)
- **Date:** 2026-12-05
- **Audience:** Controlled Public Beta Builders, Designers & Testers

## Included in `v0.1.0-beta.1`
- **Core Workflows:** Account auth & multi-device session management (`/auth`), `<90s` guided onboarding (`/onboarding`), profile & visibility controls (`/profile`), Ideas feed & nested comments (`/feed`), People/Ideas/Projects/Opportunities discovery + `Ctrl/Cmd+K` global search (`/discover`), two-way collaborator connections (`/network`), project workspaces with tasks & milestones (`/workspace`), direct/team conversations & notifications (`/messages`, `/notifications`), product showcases + feedback (`/showcase`), opportunity posting & applicant review (`/opportunities`), and organizations (`/organizations`).
- **Beta Hardening Completed (`INNO-P0-001`..`INNO-P0-004`):**
  - Dependency security overrides (`0` critical advisories via `pnpm audit --audit-level=critical`).
  - Searchable `<UserPicker />` replacing manual UUID fields in `/messages` and `/workspace`.
  - Standardized `<ApiErrorBanner />` (`<AuthPromptCard />` on HTTP `401`) across public routes.
  - Cross-origin Socket.IO single-use handshake tickets (`POST /api/v1/auth/realtime-token`, `30s` TTL, SHA-256 hashed, single-use) enabling Vercel → Render WebSocket authentication without weakening `HttpOnly` `__Host-innovanta_session` cookies.

## Excluded / Preview Routes (`v0.2.0+`)
- `/mentors` and `/moderation` remain hidden from primary navigation during Controlled Beta and display explicit `"Preview route — scheduled for post-beta release (v0.2.0)."` notices on direct access.
- Automated password-reset email delivery (`StubEmailTransport`), background worker scaling (`innovanta-worker` commented out in `render.yaml` on Render Free tier), S3 file uploads, direct PostgreSQL GIN FTS SQL integration, and Validation Lab / Proof-of-Impact models are deferred to `v0.2.0`.

## Known Limitations
- Password recovery during Controlled Beta is manual (signed-in users change passwords in `/auth` Account settings; locked-out testers contact the beta team).
- Global search (`Ctrl/Cmd+K`) routes to filtered domain list pages rather than individual record detail modals.
- Full-stack PostgreSQL integration (`live-db.spec.ts`), two-user Chromium E2E (`app.e2e.spec.ts`), and live Vercel/Render endpoint checks must be executed on a Docker-enabled / direct-TLS host before final promotion.

## Rollback Procedure
1. **Frontend (Vercel):** Instant rollback to the previous verified production deployment in the Vercel dashboard (`Deployments -> Instant Rollback`).
2. **Backend (Render):** Revert or redeploy previous Docker build commit from `main` in Render (`Manual Deploy` on `innovanta-api`). Note: `INNO-P0-001..004` introduced **zero Prisma schema/database migrations**, so rolling back application containers requires zero database down-migrations.
