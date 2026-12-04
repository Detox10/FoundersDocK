# INNOVANTA 2.0 — Release Changelog (`innovanta-monorepo/`)

## [Unreleased / v0.2.0-upgrade] - `feat/v0.2-ui-validation-mvp`

### `INNO-UPG-002` — Discover, Workspace, Showcase, Profile & Public `/u/[username]` Redesign
- **Discover (`apps/web/src/app/(shell)/discover/page.tsx`):** Upgraded to **Builders**, **Projects**, and **Opportunities** tabs backed by `/profiles`, `/projects`, and `/opportunities` with search, skill/tag/role/location/stage/type filters, quick skill chips from loaded items, and explainable match badges comparing real viewer `skills` / `interests` / `location` (silently ignoring `401` when signed out; zero fake match scores).
- **Workspace (`apps/web/src/app/(shell)/workspace/page.tsx`):** Upgraded with Project Overview header, `<select>` + card workspace switcher, `+ New Project` toggle (auto-expanded when empty), Team Roster preserving `<UserPicker mode="single" />` with zero raw UUIDs, real milestone progress bar (`completed / total`), structured 4-status Task Board (`TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`) with mobile status tabs, and real chronological Contribution History derived from tasks, milestones, and member joins.
- **Showcase (`apps/web/src/app/(shell)/showcase/page.tsx`):** Upgraded to portfolio cards highlighting `Actual Impact & Results`, protocol-validated (`^https?://` via `apps/web/src/lib/url.ts`) external `Repository / Evidence` links, `Self-Reported · Proof-of-Impact v0.2` verification badges, and expandable Community Feedback submission.
- **Builder Profile & Public View (`apps/web/src/app/(shell)/profile/page.tsx`, `apps/web/src/app/(shell)/u/[username]/page.tsx`):** Upgraded `/profile` with a Builder Credibility Overview (real projects, ideas, showcases, activity timeline, honest v0.2 Validation Lab preview, and working `"Copy Profile Link"` button) plus full Edit Profile form preserving `#prof-*` inputs, and created public `/u/[username]` powered by `GET /profiles/:identifier` with graceful `403`/`404` notices.
- **Responsive E2E (`e2e/ui-responsive.spec.ts`):** Expanded `1280x800` desktop and `390x844` mobile overflow & rendering assertions to cover `/discover`, `/workspace`, `/showcase`, and `/profile`.

## [0.2.0-dev] - `feat/v0.2-ui-validation-mvp`

### `INNO-UPG-001` — Design System Accessibility, Landing Page & Feed Positioning
- Upgraded WCAG 2.2 AA navigation ergonomics across `apps/web/src/app/globals.css` (`scroll-padding-top: 5.5rem`, `scroll-padding-bottom: 7.5rem`), `packages/ui/src/components/Button.tsx` (`min-h-[36px] min-w-[36px]` minimum pointer target on `sm` and up), `apps/web/src/components/AppShell.tsx` (`min-h-[36px] min-w-[36px]` dock, popover, close, and header buttons), and `apps/web/src/components/motion/MotionSystem.tsx` (`flex-wrap` on `JourneyStageRibbon` to prevent `390px` mobile horizontal overflow).
- Redesigned Landing Page (`apps/web/src/app/page.tsx`) around `"Build something that matters."`, the `BUILD · VALIDATE · PROVE` loop (explicitly marking `Validation Lab · Coming in v0.2` with zero dead `/validate` links), a clickable 5-stage ecosystem strip (`IDEA -> CONNECT -> BUILD -> LAUNCH -> GROW`), a subtle pure-SVG pixel accent, and zero synthetic metrics.
- Redesigned Home/Feed (`apps/web/src/app/(shell)/feed/page.tsx`) with `+ Publish Idea` drawer toggle + `New Project` (`/workspace`) header actions, segmented tabs (`Ideas`, `Active Projects`, `All Activity` clearly badged `Idea` vs `Project` backed by live `GET /ideas` and `GET /projects`), and a responsive `Community Pulse & Quick Start` rail powered strictly by live public projects with honest empty states.
- Expanded `e2e/ui-responsive.spec.ts` to cover `/` hero/pillars and `/feed` tabs at `1280x800` and `390x844` with zero horizontal overflow.

## [0.1.0-beta.1] - 2026-12-05

### `INNO-P0-004` — Cross-Origin Realtime Handshake Tickets, E2E Suite & Release Archive
- Implemented `RealtimeTicketService` (`apps/api/src/auth/realtime-ticket.service.ts`) generating 32-byte random tokens hashed with SHA-256 and stored in Redis (`realtime:ticket:<sha256>`, `30s` TTL) with atomic single-use `GETDEL`/`MULTI` consumption and bounded in-memory `Map` fallback (`MAX_MEMORY_TICKETS = 10_000`).
- Added `POST /api/v1/auth/realtime-token` in `AuthController` (`SessionAuthGuard`, `CsrfGuard`, `@Throttle(30/60s)`), added `AuthService.authenticateSessionById` to verify non-revoked/unexpired `Session` rows without schema changes, and updated `RealtimeGateway.handleConnection` to authenticate cross-origin clients via `handshake.auth.token` ONLY (explicitly ignoring `handshake.query.token`) after strict `WEB_ORIGIN` verification.
- Updated `apps/web/src/lib/realtime.ts` to request a fresh single-use ticket via `apiFetch('/auth/realtime-token', { method: 'POST' })` on Socket.IO `auth` callback and abort cleanly on `401`; updated status badges on `/messages` and `/notifications` (`Live` / `Auto-sync / Offline`).
- Added 7 security/unit test assertions in `apps/api/src/realtime/realtime.spec.ts` (`62/62` API tests passing) and expanded `e2e/app.e2e.spec.ts` across onboarding, feed ideas, `UserPicker` workspace/DM flows, showcase, and discover (`live-db.spec.ts` & `app.e2e.spec.ts` noted `NOT VERIFIED` locally due to stopped Docker daemon).
- Added `docs/06-DEPLOYMENT/RELEASE_NOTES.md`, synchronized all governance/audit docs, and produced clean credential-free source ZIP `..\INNOVANTA-2.0-v0.1.0-beta.1-source.zip` from `HEAD`.

### `INNO-P0-003` — Searchable User Pickers & `<90s` Post-Signup Onboarding (`76e80cd`)
- Built `apps/web/src/components/UserPicker.tsx` supporting `single` and `multiple` selection, 250ms debounced `/profiles` directory search + quick-pick accepted `/connections` suggestions, keyboard navigation (`ArrowUp`/`ArrowDown`/`Enter`/`Escape`), chip removal, and `User.id` resolution (`Profile.userId`, zero backend changes needed).
- Replaced remaining raw UUID inputs on `/messages` (`mode="multiple"`) and `/workspace` (`mode="single"` + `CONTRIBUTOR`/`MAINTAINER` role selector) with `<UserPicker />`.
- Created `<90s` guided onboarding flow at `apps/web/src/app/(shell)/onboarding/page.tsx` (focus presets, optional `@username`, quick skill chips + custom skills, `Location`/`Bio`, `PATCH /profiles/me`, `"Skip for now"`, and tailored first-action CTA) and updated `/auth` (`auth/page.tsx`) to redirect new registrations to `/onboarding` + surface `"Continue to Feed"` for logged-in sessions.
- Added `StateNotice kind="info"` unit test in `packages/ui/src/ui.spec.tsx`, updated `e2e/app.e2e.spec.ts` registration expectation to `/onboarding`, and added `/onboarding` desktop/mobile overflow checks to `e2e/ui-responsive.spec.ts`.

### `INNO-P0-002` — Beta Scope Freeze & UI/UX Defect Cleanup (`06fa07b`)
- Frozen beta primary/secondary navigation in `apps/web/src/components/AppShell.tsx` to exclude `/mentors` and `/moderation` from floating dock and `"More"` popover; added `<StateNotice kind="info">` `"Preview route — scheduled for post-beta release (v0.2.0)."` notices on `/mentors` and `/moderation` (extending `ViewStateKind` in `packages/ui/src/components/StateNotice.tsx` with `'info'`).
- Fixed `/opportunities` displaying API errors inside `StateNotice kind="success"`, and standardized `<ApiErrorBanner />` (`<AuthPromptCard />` on `401` + human-readable offline/5xx feedback) + disabled submitting states across `/feed`, `/discover`, `/showcase`, and `/opportunities`.
- Replaced the non-functional emailed reset-token form on `/auth` (`apps/web/src/app/(shell)/auth/page.tsx`) with an honest `"Password Recovery (Beta)"` notice card while preserving signed-in password changes, sign-in, sign-up, and sign-out.
- Verified zero remaining imports and deleted legacy stub `apps/web/src/components/ShellPlaceholderView.tsx`.
- Fixed `390px` mobile flex-wrap and word-break layout risks across `/feed`, `/discover`, `/workspace`, `/showcase`, `/opportunities`, `/messages`, and `/moderation`.

### `INNO-P0-001` — Release Branch, Dependency Overrides & Audit Baseline (`3c8817d`)
- Isolated pre-beta Neon scratch files (`@neon/config`, `@neon/env`, `hello.ts`, `neon.ts`, `.gitignore` diff) via `git stash` (`pre-beta-neon-scratch-backup`), ignored `.neon/`, and created clean branch `release/v0.1.0-beta.1` from `main` (`c41eef8`).
- Applied semver-safe security overrides in `pnpm-workspace.yaml` (`cross-spawn`, `body-parser`, `ws`, `"express>path-to-regexp"`, `lodash`, `js-yaml`, `postcss`), reducing `pnpm audit` from `55` (`1` critical, `19` high) to `38` (`0` critical, `9` high) with `AUDIT_CRITICAL_RC=0`.
- Added `packages/api-contracts/**` to `render.yaml` `buildFilter.paths`, reconciled stale `README.md` security badge, and established synchronized `docs/00-GOVERNANCE/`..`docs/06-DEPLOYMENT/` baseline.
