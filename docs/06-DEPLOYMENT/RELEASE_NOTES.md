# FoundersDocK — Release Notes (`v0.3.0`, `v0.2.0` & `v0.1.0-beta.1` Rollback)

- **Current Production Release (`main`):** `v0.3.0` — **FoundersDocK** (`2026-12-08`, tag `v0.3.0`)
- **Backup & Rollback Refs (Preserved Intact):** `backup/ui-v0.2.0-bento` (`22b9004`), `ui-backup-v0.2.0` (`74cf9a3`), and `release/v0.1.0-beta.1` (`f0a4394`)

---

## What's New in `v0.3.0` (**FoundersDocK**)
- **Circular `<OrbitalNavHub />`, Plain-English `<InfoTooltip />` & GPU Spring Motion (`FDK-UX-004`, `FDK-UX-005`):** Replaced the traditional left sidebar with an interactive Obsidian `#111318` + Electric Lime `#C8F352` Orbital Hub, added plain-English hover/tap-to-pin tooltips for non-technical founders, tightened Bento grid alignment, and added CSS spring micro-interactions respecting `prefers-reduced-motion`.
- **Shareable Validation Reports, Readiness Score & Trust Seals (`FDK-GROWTH-001`, `FDK-TRUST-001`):** Public `/report/[campaignId]` scorecards (`0–100` Readiness Score), XML-safe GitHub README SVG badges, `safePublicUrlSchema` SSRF/XSS filtering, Active Sessions control (`/profile` -> Security), HMAC-SHA256 Proof Seals (`FDK-XXXX-XXXX-XXXX`), and deterministic Smart Triage clustering.
- **Give-to-Get Credits, Verified Referrals, Emails & Cohorts (`FDK-RETENTION-001`, `FDK-ENGINE-001`, `FDK-COHORT-001`):** Atomic `CreditLedger` (`creditBalance @default(2)`), `?ref=` single-payout referral rewards, weekly streak momentum + action cues, Resend email notifications & weekly digest worker, and `/cohorts` + `/cohorts/[slug]` public Judge Leaderboard.
- **Fast Auth, Duplicate Protection, Google/GitHub OAuth 2.0 & 1-Click GitHub Project Sync (`FDK-AUTH-002`, `FDK-OAUTH-001`, `FDK-REL-003`):** Case-insensitive duplicate `409` protection + recovery actions, OWASP Argon2id fast login (`m=19456,t=2,p=1`), PKCE Google + read-only `read:user user:email` GitHub OAuth with AES-256-GCM token encryption at rest, `<GithubImportModal />` project sync in `/workspace`, multi-origin Socket.IO `WEB_ORIGIN` handling, and clean prod hiding of unconfigured OAuth buttons.
- **4 Strictly Additive Prisma Migrations (`10` total):** `20261206165446_add_credits_and_email_prefs`, `20261206212344_add_credits_and_referrals`, `20261206213258_add_cohorts`, and `20261207062011_add_oauth_accounts` (zero `DROP TABLE` or `DROP COLUMN`; idempotently applied on Render via `apps/api/Dockerfile`).

---

## What's New in `v0.2.0` (**FoundersDocK**)
- **User-Facing Rebrand to FoundersDocK:** Updated all web page titles/metadata, `AppShell`, landing hero, auth/onboarding notices, public builder profiles (`/u/[username]`), OpenAPI title (`FoundersDocK API`), `README.md`, and 5 XML-validated pixel-art SVGs while keeping `@innovanta/*` workspace packages and Render/Vercel service identifiers stable.
- **Modern Bento SaaS Experience & Interactive Micro-UX:** Redesigned `/` Hero, `/feed`, `/discover`, `/workspace`, `/validate`, `/showcase`, `/profile`, `/u/[username]`, `/messages`, and `<UserPicker />` with Framer Motion `InteractiveTabs`, global obsidian/lime `ToastProvider`, `InteractiveBentoCard` hover/press motion, 1-click task progression, and pulsing realtime `Live` status indicators.
- **Validation Lab & Proof-of-Impact (`BUILD -> VALIDATE -> PROVE`):**
  - Additive Prisma migration `20261205000000_v020_validation_lab_proof_of_impact` (`30` total models) with anti-abuse protections (`no self-test`, `no self-review`, `no duplicate submission/retest`, atomic `+10`/`+5` reputation awards).
  - **Live Verified Testers Leaderboard (`GET /api/v1/validation/leaderboard`):** Public rank list strictly filtering `Profile.visibility === 'PUBLIC'` with zero exposed emails.
  - **Earned Proof-of-Work Milestone Badges (`ProofMilestoneBadges`):** `First Verified Impact`, `Shipped Catalyst`, `Retest Verifier`, and `Trusted Validator` computed strictly from verified validation events.
- **Production Operations & Hardening (`INNO-REL-001`):** Added Express `trust proxy` + explicit `0.0.0.0` binding in `apps/api/src/main.ts`, copied `pnpm-workspace.yaml` in `apps/api/Dockerfile`, aligned `apps/web/Dockerfile` ARGs (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_REALTIME_URL`), and certified full clean PostgreSQL 16 + Redis 7 E2E (`live-db` `2/2`, Playwright `2/2`, `0` criticals).

---

## Previous Release (`v0.1.0-beta.1` — `release/v0.1.0-beta.1`)
- **Core Beta Workflows:** Auth & sessions (`/auth`), `<90s` onboarding (`/onboarding`), profiles (`/profile`), Ideas feed (`/feed`), search/discover (`/discover`), connections (`/network`), project workspaces (`/workspace`), Socket.IO messaging (`/messages`, single-use `POST /api/v1/auth/realtime-token` tickets), notifications, showcases, opportunities, and organizations.

## Known Limitations
- Password recovery remains manual (signed-in users rotate passwords in `/auth`; automated email delivery uses `StubEmailTransport` when `innovanta-worker` is scaled on paid Render).
- Post-push Vercel/Render cloud production smoke verification (`https://innovanta-2-0.vercel.app`, `https://innovanta-api.onrender.com/api/v1/health/ready`) runs upon GitHub push & cloud deploy completion.

## Rollback Procedure
1. **Frontend (Vercel):** Instant rollback in Vercel (`Deployments -> Instant Rollback`).
2. **Backend (Render):** Redeploy `release/v0.1.0-beta.1` (`f0a4394`) on `innovanta-api` (`apps/api/Dockerfile` runs idempotent `prisma migrate deploy`; `v0.2.0` migration is purely additive with zero destructive table drops).
