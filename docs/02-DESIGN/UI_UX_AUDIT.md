# INNOVANTA 2.0 — UI / UX Audit (`INNO-AUD-001` Baseline)

## Design System & Accessibility Strengths Verified
- **Tokens & Typography:** Light canvas `#F8FAFC`, hairline slate borders, `Inter` (`--font-sans`) & `JetBrains_Mono` (`--font-mono`) in `apps/web/src/app/layout.tsx`, springs/tokens in `packages/ui/src/tokens.ts`.
- **Motion & Reduced Motion:** `<MotionConfig reducedMotion="user">` in `apps/web/src/components/motion/MotionSystem.tsx:11-13`, CSS `@media (prefers-reduced-motion: reduce)` in `apps/web/src/app/globals.css:29-38`, `motion-reduce:animate-none` in `packages/ui/src/components/Skeleton.tsx:26`.
- **Floating Glass Island Dock:** `AppShell.tsx:247-342` limits mobile dock to 5 icons (`primaryMobile: true`), provides `More` popover for all 13 shell routes, `Escape` dismissal, and `pb-32` bottom clearance.

## Defect & UX Friction Inventory (Targeting `INNO-P0-003`)

| Severity | Issue | Exact Location | Impact on Beta Users |
| :--- | :--- | :--- | :--- |
| **P0** | Raw `"Mentor User UUID"` text input & missing mentor role onboarding | `apps/web/src/app/(shell)/mentors/page.tsx:100-107` | Users cannot browse or request sessions cleanly if mentors are absent or UUIDs are hidden; `MENTOR` role has no self-serve assignment path. |
| **P0** | Raw `"Participant User UUID(s), comma-separated"` input | `apps/web/src/app/(shell)/messages/page.tsx:239-246` | Impossible for normal beta users to start a DM without inspecting database/API UUIDs. |
| **P0** | Raw `"Add collaborator UUID..."` input | `apps/web/src/app/(shell)/workspace/page.tsx:294-300` | Project owners cannot invite collaborators by name/username/connection. |
| **P0** | Raw `"Target UUID"` reporting input without contextual Report triggers | `apps/web/src/app/(shell)/moderation/page.tsx:112-119` | Users have no intuitive way to report abusive ideas/profiles/messages from content cards. |
| **P0** | Wrong `StateNotice` status tone for errors on Opportunities | `apps/web/src/app/(shell)/opportunities/page.tsx:128` | Errors (`setNotice(formatApiError(err))`) render inside `<StateNotice kind="success" ... />` with a green checkmark icon. |
| **P0** | Missing `<ApiErrorBanner />` (showing raw 401 text instead of `<AuthPromptCard />`) | `apps/web/src/app/(shell)/feed/page.tsx:147`, `discover/page.tsx:146`, `showcase/page.tsx:113`, `opportunities/page.tsx:128` | Unauthenticated submit/apply actions display error notices instead of sign-in prompt cards; `/discover` also renders errors in `kind="success"`. |
| **P1** | Zero post-signup onboarding or redirect | `apps/web/src/app/(shell)/auth/page.tsx:75-99,214-225` | New registrants remain on `/auth` without profile setup / discovery guidance. |
| **P1** | Broken password-reset delivery expectation | `apps/web/src/app/(shell)/auth/page.tsx:358-395` | UI asks user for a `Reset token` even though API (`auth.service.ts:290-323`) never sends an email. |
| **P1** | Mobile `390px` horizontal squeeze / wrapping risks | `workspace/page.tsx:292`, `showcase/page.tsx:214`, `messages/page.tsx:340`, `moderation/page.tsx:165` | Unwrapped `flex gap-2` form rows and unbroken UUID strings risk cramped/clipped controls at `390px`. |
| **P2** | Unused legacy stub component left in codebase | `apps/web/src/components/ShellPlaceholderView.tsx` | Contains outdated "not implemented yet" copy (currently unused by routes). |
| **P2** | Global Search (`Ctrl/Cmd+K`) links only to list pages | `apps/web/src/components/AppShell.tsx:64-77,384-390` | Clicking a specific item navigates to `/feed`, `/discover`, `/workspace`, `/opportunities`, or `/organizations` without opening that item. |
