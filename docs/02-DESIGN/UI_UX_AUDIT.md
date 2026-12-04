# INNOVANTA 2.0 — UI / UX Audit (`INNO-AUD-001` Baseline)

## Design System & Accessibility Strengths Verified
- **Tokens & Typography:** Light canvas `#F8FAFC`, hairline slate borders, `Inter` (`--font-sans`) & `JetBrains_Mono` (`--font-mono`) in `apps/web/src/app/layout.tsx`, springs/tokens in `packages/ui/src/tokens.ts`.
- **Motion & Reduced Motion:** `<MotionConfig reducedMotion="user">` in `apps/web/src/components/motion/MotionSystem.tsx:11-13`, CSS `@media (prefers-reduced-motion: reduce)` in `apps/web/src/app/globals.css:29-38`, `motion-reduce:animate-none` in `packages/ui/src/components/Skeleton.tsx:26`.
- **Floating Glass Island Dock:** `AppShell.tsx:247-342` limits mobile dock to 5 icons (`primaryMobile: true`), provides `More` popover for all 13 shell routes, `Escape` dismissal, and `pb-32` bottom clearance.

## Defect & UX Friction Inventory (Targeting `INNO-P0-003`)

| Severity | Issue | Exact Location | Status / Impact on Beta Users |
| :--- | :--- | :--- | :--- |
| **P0** | Raw `"Mentor User UUID"` text input & missing mentor role onboarding | `apps/web/src/app/(shell)/mentors/page.tsx:100-107`, `AppShell.tsx` | **DEFERRED / MITIGATED (`INNO-P0-002`):** Removed `/mentors` from `AppShell` beta nav and added `v0.2.0` preview notice. Full role onboarding queued for `v0.2.0`. |
| **P0** | Raw `"Participant User UUID(s), comma-separated"` input | `apps/web/src/app/(shell)/messages/page.tsx` | **FIXED (`INNO-P0-003`):** Replaced with `<UserPicker mode="multiple" />` searching `/profiles` + accepted `/connections`. |
| **P0** | Raw `"Add collaborator UUID..."` input | `apps/web/src/app/(shell)/workspace/page.tsx` | **FIXED (`INNO-P0-003`):** Replaced with `<UserPicker mode="single" />` + `CONTRIBUTOR`/`MAINTAINER` role selector. |
| **P0** | Raw `"Target UUID"` reporting input without contextual Report triggers | `apps/web/src/app/(shell)/moderation/page.tsx:112-119`, `AppShell.tsx` | **DEFERRED / MITIGATED (`INNO-P0-002`):** Removed `/moderation` from `AppShell` beta nav and added `v0.2.0` preview notice. |
| **P0** | Wrong `StateNotice` status tone for errors on Opportunities | `apps/web/src/app/(shell)/opportunities/page.tsx` | **FIXED (`INNO-P0-002`):** Separated `error` (`<ApiErrorBanner />`) from `successMessage` (`StateNotice kind="success"`). |
| **P0** | Missing `<ApiErrorBanner />` on public routes | `feed/page.tsx`, `discover/page.tsx`, `showcase/page.tsx`, `opportunities/page.tsx` | **FIXED (`INNO-P0-002`):** All 4 routes now render `<ApiErrorBanner />` (`<AuthPromptCard />` on `401`) and separate success notices. |
| **P1** | Zero post-signup onboarding or redirect | `apps/web/src/app/(shell)/auth/page.tsx`, `(shell)/onboarding/page.tsx` | **FIXED (`INNO-P0-003`):** Added `<90s` `/onboarding` flow + automatic post-register redirect from `/auth`. |
| **P1** | Broken password-reset delivery expectation | `apps/web/src/app/(shell)/auth/page.tsx` | **FIXED (`INNO-P0-002`):** Replaced dead reset-token form with honest `"Password Recovery (Beta)"` notice while keeping signed-in password change active. |
| **P1** | Mobile `390px` horizontal squeeze / wrapping risks | `feed`, `discover`, `workspace`, `showcase`, `opportunities`, `messages`, `moderation` | **FIXED (`INNO-P0-002`):** Applied `flex-col sm:flex-row`, `flex-wrap`, `min-w-0`, `break-words`, and `break-all` across action rows and UUID strings. |
| **P2** | Unused legacy stub component left in codebase | `apps/web/src/components/ShellPlaceholderView.tsx` | **FIXED (`INNO-P0-002`):** Deleted after confirming zero imports. |
| **P2** | Global Search (`Ctrl/Cmd+K`) links only to list pages | `apps/web/src/components/AppShell.tsx:64-77,384-390` | **BACKLOG (`v0.2.0`):** Direct deep-linking to specific item detail modals/views. |
| **P1** | Landing positioning & `/feed` visual hierarchy (`INNO-UPG-001`) | `apps/web/src/app/page.tsx`, `apps/web/src/app/(shell)/feed/page.tsx`, `globals.css`, `Button.tsx`, `AppShell.tsx`, `MotionSystem.tsx` | **UPGRADED (`INNO-UPG-001`):** Added WCAG 2.2 AA `scroll-padding`, `36px+` interactive targets, and mobile `flex-wrap` in `JourneyStageRibbon`; redesigned `/` (`BUILD · VALIDATE · PROVE` + clickable 5-stage strip) and `/feed` (`Ideas` / `Active Projects` / `All Activity` tabs, composer toggle, live `Community Pulse` rail) — Wave 2 (`/discover`, `/workspace`, `/showcase`, `/profile`) queued for `INNO-UPG-002`. |
