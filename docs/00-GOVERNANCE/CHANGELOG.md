# INNOVANTA 2.0 — Release Changelog (`innovanta-monorepo/`)

## [0.1.0-beta.1] - 2026-12-05

### `INNO-P0-003` — Searchable User Pickers & `<90s` Post-Signup Onboarding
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
