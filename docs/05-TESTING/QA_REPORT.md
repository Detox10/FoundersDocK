# INNOVANTA 2.0 — Localhost Full-Stack QA Report (`INNO-UI-102` / `INNO-UPG-004`)

> **Date:** 2026-12-05
> **Branch:** `feat/v0.2-bento-ui-overhaul` (Interactive Wave 2 + Leaderboard + Milestone Badges)
> **Target Environment:** Local Docker PostgreSQL 16 + Redis 7 (`docker-compose.yml`, bound via `POSTGRES_PORT=5433` & `REDIS_PORT=6380` alongside an existing co-resident container on `5432`), built `@innovanta/api` (`http://localhost:4000`), built `@innovanta/web` (`http://localhost:3000`).

---

## 0. Current Interactive Wave Verification Status (`POST a8d2f27`)
- **Pre-Flight Memory Gate (`Get-CimInstance Win32_OperatingSystem`):**
  - Pre-build: `FreePhysMB=760 MB`, `FreeVirtMB=2660 MB` (`>= 1500 MB`, passed; audit/typecheck/unit/builds completed).
  - Pre-Playwright (after starting Docker Desktop + `innovanta_postgres_dev` + `innovanta_redis_dev`): **`FreePhysMB=373 MB`, `FreeVirtMB=857 MB` (`< 1500 MB`)** -> stopped cleanly at `LOW_MEMORY_ABORT` before starting temporary `:4000` / `:3000` Node servers or Chromium.
- **Playwright Re-Run (`app.e2e.spec.ts` leaderboard/badge assertions + `ui-responsive.spec.ts`) & `:3000/api/v1/validation/leaderboard` HTTP Probe:** **`NOT VERIFIED` / `BLOCKED BY LOW HOST MEMORY` (`FreeVirtMB=857 < 1500`)** on current HEAD; requires re-running once Windows commit memory has `>= 1500 MB` free after Docker startup.
- **Verified Static, Unit & Build Gates on Current Code:**
  - `pnpm audit --audit-level=critical`: **0** critical (`39` total: `6` low, `24` moderate, `9` high)
  - `pnpm exec turbo run typecheck --concurrency=1`: **7/7** packages passed
  - `pnpm --filter @innovanta/ui test`: **1/1** file, **4/4** tests passed
  - `pnpm --filter @innovanta/worker test`: **1/1** file, **4/4** tests passed
  - `pnpm --filter @innovanta/api test -- --maxWorkers=1`: **25/25** files, **69/69** tests passed (including `validation.service.spec.ts` `7/7` proving public leaderboard ranking & `PRIVATE`/`CONNECTIONS` exclusion)
  - `pnpm --filter @innovanta/api build`: passed (`0`)
  - `@innovanta/web` production build (`next build`): passed (**19/19** routes)

---

## 1. Prior Baseline Wave 2 Certification (`a8d2f27`, Pre-Leaderboard/Badges)
- **Docker Services (`docker compose up -d --wait`):**
  - `innovanta_postgres_dev` (`postgres:16-alpine`): **Up (healthy)**
  - `innovanta_redis_dev` (`redis:7-alpine`): **Up (healthy)**
- **Prisma Migrations:** `6 migrations found in prisma/migrations`, `No pending migrations to apply` (`20261205000000_v020_validation_lab_proof_of_impact`; zero schema changes in `INNO-UI-102`).

## 2. Localhost Health Probes (`:4000` & `:3000`)
- `GET http://127.0.0.1:4000/api/v1/health/ready` -> `200` `{"status":"ready","service":"innovanta-api","database":"connected"}`
- `GET http://127.0.0.1:3000/api/v1/health/ready` -> `200` `{"status":"ready","service":"innovanta-api","database":"connected"}` (Next.js same-origin proxy `/api/v1/*` -> `:4000`)

## 3. Full-Stack Two-User Playwright E2E & Responsive Certification
- **Command:** `pnpm exec playwright test e2e/app.e2e.spec.ts e2e/ui-responsive.spec.ts --workers=1` against `http://localhost:3000`
- **Result:** **2/2 passed** (`24.4s` total):
  - `e2e/app.e2e.spec.ts` (**1/1 passed**, `19.6s`):
    - Two-user `/auth` -> `/onboarding` (`@username` + `TypeScript` skill persist).
    - Bento `/feed` composer drawer + idea publish + segmented tabs.
    - Bento `/workspace` project creation, `<UserPicker />` member invite (`Team members (2)`), Milestone completion (`100% complete`), and 4-column Task Board progression (`Start` -> `Review`).
    - Bento `/validate` (Validation Lab): Founder launches & publishes campaign on founder-only project; independent tester starts at `0 Rep`, submits `HIGH` severity findings; Founder verifies `Mark Helpful (+10 Rep)` + logs shipped improvement; Tester confirms `Retest (+5 Rep)`.
    - Verified **`15 Rep`** (`+10` + `+5`) and traceable project impact history on BOTH Bento `/profile` and public `/u/<handleB>`, with **0** private email addresses in rendered DOM.
    - Bento `/messages`: verified Socket.IO **`Live`** status on both User A and User B via `POST /api/v1/auth/realtime-token`, `<UserPicker />` conversation creation, and live DM delivery.
    - Verified `/discover` & `/showcase` load cleanly; `serverErrors = []` (`0` HTTP 500s) and `pageErrors = []` (`0` uncaught JS errors).
  - `e2e/ui-responsive.spec.ts` (**1/1 passed**, `3.4s`): verified desktop (`1280x800`) and mobile (`390x844`) zero horizontal overflow across `/`, `/feed`, `/messages`, `/onboarding`, `/discover`, `/validate`, `/workspace`, `/showcase`, and `/profile`.

## 4. Real Bugs Caught & Fixed During Wave 2 Bento QA
1. **`packages/ui/src/components/Skeleton.tsx` (`TableRowSkeleton`):** Nesting `<TableRowSkeleton />` inside a padded Bento `<Card>` on `/messages` caused horizontal overflow (`scrollWidth > 390`) on mobile viewports while loading. Fixed by adding `min-w-0 flex-1`, `overflow-hidden`, `w-28 max-w-full sm:w-36`, and `hidden sm:block` on the secondary placeholder pill.
2. **`e2e/app.e2e.spec.ts` (Validation Lab campaign locator):** The new 2-column Bento grid wrapper introduced an outer `.grid > div` around all left-column campaigns; updated the card selector to `.md\\:grid-cols-2 > div` so each campaign's `Inspect & Test` button resolves uniquely.
3. **`apps/web/src/app/(shell)/discover/page.tsx` (`FilterToolbar`):** Overriding `FilterToolbar`'s built-in `sm:flex-row` required `sm:flex-col sm:items-stretch` + `inline-flex w-fit` on the category tab strip so the 3 filter rows stack cleanly on desktop (`1280px`) without truncating placeholders.

## 5. Bento QA Screenshots Captured (`test-results/bento-qa/`, gitignored)
- `landing-desktop-1280x800.png`, `landing-mobile-390x844.png`
- `feed-desktop-1280x800.png`, `feed-mobile-390x844.png`
- `discover-desktop-1280x800.png`, `discover-mobile-390x844.png`
- `validate-desktop-1280x800.png`, `validate-mobile-390x844.png`
- `workspace-desktop-1280x800.png`, `workspace-mobile-390x844.png`
- `profile-desktop-1280x800.png`, `profile-mobile-390x844.png`
- `messages-desktop-1280x800.png`, `messages-mobile-390x844.png`

## 6. Current Static, Build & Security Gates
- `pnpm exec turbo run typecheck --concurrency=1`: **7/7** packages passed
- `pnpm --filter @innovanta/ui test`: **1/1** file, **4/4** tests passed
- `pnpm --filter @innovanta/worker test`: **1/1** file, **4/4** tests passed
- `pnpm --filter @innovanta/api test -- --maxWorkers=1`: **25/25** files, **69/69** tests passed
- `pnpm --filter @innovanta/api build` + `@innovanta/web` `next build`: both passed (`19/19` Next.js routes)
- `pnpm audit --audit-level=critical`: **0** critical (`39` total: `6` low, `24` moderate, `9` high)
- **Live Cloud Deployment (`Vercel` / `Render` / `Neon`) & Post-Leaderboard Localhost E2E:** `NOT VERIFIED` (`FreeVirtMB=857 < 1500` during pre-Playwright Docker startup).
