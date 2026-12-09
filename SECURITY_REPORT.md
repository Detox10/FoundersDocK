# FoundersDocK — Defensive Security Audit & Hardening Report

**Branch:** `security-hardening` | **Scope:** Monorepo (`apps/web`, `apps/api`, `apps/worker`, `packages/*`, `.github/`) | **Environment Tested:** Local repo & local Docker (`127.0.0.1:5433` PostgreSQL 16 + `127.0.0.1:6379` Redis 7)

---

## Executive Summary

- **Phase 0 (`f96b203`)**: Patched React RSC advisories by upgrading `react` and `react-dom` across `apps/web` and `packages/ui` to `19.3.1` alongside `next@15.5.29` (`0` Critical advisories across the workspace) and added `.github/dependabot.yml`.
- **Phase 1 (`bb5b070`)**: Documented real trust boundaries, assets, threat actors, and route/API access-control inventory in `docs/THREAT_MODEL.md`.
- **Phases 2–3 (`docs/SECURITY_REMEDIATION_PLAN.md`)**: Audited 30 standard categories, Next.js browser security posture, and 10 FoundersDocK-specific abuse scenarios, identifying 10 concrete hardening items (`SEC-01` through `SEC-10`).
- **Phase 4 (`09a5be8`, `e2c3b3b`, `81a55c3`, `f05ebe7`)**: Implemented all 10 remediations (`SEC-01`–`SEC-10`) cleanly in 4 focused commits with zero Prisma schema changes and zero UI/UX changes.
- **Phase 5**: Added security regression tests across `apps/api/src/**/*.spec.ts`, passed all 6 workspace `tsc --noEmit` checks, passed `@innovanta/ui` (`9/9`), `@innovanta/worker` (`4/4`), `@innovanta/api` (`28/28` files, `103/103` tests), passed `nest build` + `next build` (`22/22` routes), and verified live HTTP security headers (`200`), `Cache-Control: no-store, private` (`200`/`401`), and `0` console/page/CSP errors on `/` & `/auth` via headless Chromium.
- **v0.4.1 Deep Security Hardening Pass (`FDK-SEC-002` — `e73d099`, `e10a09e`, `cd7db09`, `07faba3` on `security-hardening-v2`)**: Upgraded CSP to per-request Edge cryptographic nonces (`SEC-11`, removing `'unsafe-inline'` from `script-src`), hardened numeric `TRUST_PROXY_HOPS` & verified anti-XFF spoofing protection (`SEC-12`), added anti-Sybil reputation controls & cross-account IDOR test coverage (`SEC-13`), enforced fail-closed production boot checks + server-side pagination caps (`<= 50`) + `60/60s` read throttles (`SEC-14`), passing `6/6` `tsc`, `ui` (`9/9`), `worker` (`4/4`), `api` (`29/29` files, `112/112` tests), `nest build` + `next build`, live rotating nonce CSP & theme toggle checks across `/`, `/validate`, `/discover`, `/auth`, and `e2e/ui-responsive.spec.ts` (`1/1`).

---

## Findings & Remediation Ledger

| ID | Category | Severity | Affected Files | Status | Commit / Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `DEP-RSC` | Supply Chain / RSC CVEs | **Critical** | `apps/web/package.json`, `packages/ui/package.json`, `pnpm-lock.yaml`, `.github/dependabot.yml` | **Fixed** | `f96b203` — Upgraded `react`/`react-dom` to `19.3.1` (`next@15.5.29`); `0` Critical advisories; added weekly Dependabot updates. |
| `SEC-01` | Browser Security Headers & CSP | **High** | `apps/web/next.config.mjs` | **Fixed** | `09a5be8` — Enabled `poweredByHeader: false`, `productionBrowserSourceMaps: false`, `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and prod `Strict-Transport-Security`. Verified live on `http://localhost:3000/` (`0` CSP violations). |
| `SEC-02` | Proof Seal Fail-Closed & Oracle Fix | **Medium** | `apps/api/src/validation/validation.service.ts`, `packages/api-contracts/src/index.ts` | **Fixed** | `09a5be8` — `computeProofFingerprint` fails closed in production (`InternalServerErrorException`) if `SESSION_SECRET` is unset; `verifyCampaignProof` omits `fingerprint` when `valid === false`. Covered in `validation.service.spec.ts`. |
| `SEC-03` | Private Response Cache Control | **Medium** | `apps/api/src/common/middleware/private-cache-control.middleware.ts`, `apps/api/src/app.module.ts` | **Fixed** | `09a5be8` — Applied `Cache-Control: no-store, private` and `Pragma: no-cache` on private `/api/v1/*` routes (`auth`, `users/me`, `profiles/me`, `messages`, `conversations`, `notifications`, `projects/mine`, `projects/github`, `moderation`, `reports`, `validation/{credits,momentum}`, `cohorts`). Verified live on `/api/v1/auth/csrf` & `/api/v1/auth/me`. |
| `SEC-04` | OAuth State Replay & Outbound Timeouts | **High** | `apps/api/src/auth/oauth.service.ts`, `apps/api/src/auth/oauth.controller.ts` | **Fixed** | `e2c3b3b` — Added crypto `nonce` in signed state persisted in Redis (`oauth:state:<nonce>`, `600s` TTL, bounded in-memory fallback) with atomic `GETDEL`/`MULTI` consumption; added `10s` `AbortController` timeouts on all 5 Google/GitHub `fetch()` calls. Covered in `oauth.service.spec.ts`. |
| `SEC-05` | GitHub Import SSRF Host Allowlist & Throttle | **Medium** | `packages/validators/src/index.ts`, `apps/api/src/projects/{projects.service.ts,projects.controller.ts}` | **Fixed** | `e2c3b3b` — Restricted `importGithubRepoItemSchema.repoUrl` to `https://github.com/<owner>/<repo>` (no credentials/non-GitHub hosts); added `10s` `AbortController` + `redirect: 'error'` on `listGithubRepos`; added `@Throttle` (`20/60s` repos, `10/60s` import). Covered in `projects.service.spec.ts`. |
| `SEC-06` | Reputation & Retest Concurrency Hardening | **Medium** | `apps/api/src/validation/validation.service.ts` | **Fixed** | `81a55c3` — Enforced atomic conditional `updateMany` inside `$transaction` for `reviewSubmission` & `retestImprovement` and mapped Prisma `P2002` to `409 ConflictException` so concurrent double-clicks cannot double-award Rep/Credits or emit `500`. Covered in `validation.service.spec.ts`. |
| `SEC-07` | Abuse Throttles, Block Check & Login Cooldown | **Medium** | `apps/api/src/cohorts/cohorts.controller.ts`, `apps/api/src/messaging/{messaging.controller.ts,messaging.service.ts}`, `apps/api/src/auth/auth.service.ts` | **Fixed** | `81a55c3` — Added `@Throttle` (`10/60s` `POST /cohorts/join`, `20/60s` `POST /conversations`); blocked DM creation when `ConnectionRequest.status === 'BLOCKED'`; added 10-attempt / 15m Redis progressive cooldown (`429 TOO_MANY_LOGIN_ATTEMPTS`) cleared on valid login while keeping uniform `Invalid email or password.` messages before threshold. Covered in `auth.service.spec.ts` & `messaging.service.spec.ts`. |
| `SEC-08` | Reserved Usernames & Tighter Body Limit | **Low** | `packages/validators/src/index.ts` | **Fixed** | `81a55c3` — Added `RESERVED_USERNAMES` (`36` handles including `admin`, `api`, `auth`, `moderation`, `foundersdock`, `root`, `support`, `system`) to `updateProfileSchema.username`; lowered default `BODY_LIMIT` from `'1mb'` to `'256kb'`. Covered in `auth.service.spec.ts` & `env.spec.ts`. |
| `SEC-09` | Declarative Moderation Guard & Security Audit Logs | **Medium** | `apps/api/src/auth/{session-auth.guard.ts,auth.module.ts}`, `apps/api/src/moderation/moderation.controller.ts`, `apps/api/src/auth/auth.service.ts` | **Fixed** | `f05ebe7` — Added `ModeratorOrAdminGuard` (`MODERATOR` \| `ADMIN`) on moderation queue/review/audit routes; recorded non-PII `AuditLog` entries for `PASSWORD_CHANGED`, `ACCOUNT_DELETED`, and `SESSIONS_REVOKED`. Covered in `session-auth.guard.spec.ts` & `auth.service.spec.ts`. |
| `SEC-10` | DPDP Data Export & OAuth-Only Deletion | **Low** | `apps/api/src/auth/{auth.controller.ts,auth.service.ts}`, `packages/validators/src/index.ts` | **Fixed** | `f05ebe7` — Added `GET /api/v1/auth/export` (`SessionAuthGuard`, `@Throttle(3/300s)`, sanitized JSON export omitting all hashes/tokens) and `confirmEmail` verification path in `deleteAccount` for OAuth-only users (`passwordHash === null`). Covered in `auth.service.spec.ts`. |
| `SEC-11` | Per-Request Nonce-Based Strict CSP | **High** | `apps/web/src/middleware.ts`, `apps/web/src/app/layout.tsx`, `apps/web/next.config.mjs` | **Fixed** | `e73d099` — Edge Web Crypto CSPRNG 16-byte `nonce` forwarded via `x-nonce` onto `<head>` theme script & Next.js SSR; removed `'unsafe-inline'` from `script-src` (`'self' 'nonce-...' 'strict-dynamic'`) and removed duplicate static CSP from `next.config.mjs`. Verified live distinct nonces & `0` CSP violations across `/`, `/validate`, `/discover`, `/auth`. |
| `SEC-12` | Numeric Reverse-Proxy `trust proxy` & Anti-XFF Spoofing | **Medium** | `packages/validators/src/index.ts`, `apps/api/src/main.ts`, `apps/api/src/config/env.spec.ts`, `apps/api/src/security/http-security.spec.ts` | **Fixed** | `e10a09e` — Added validated integer `TRUST_PROXY_HOPS` (`0..5`, defaulting `1` in prod / `0` dev/test) passed numerically to `app.set('trust proxy', env.TRUST_PROXY_HOPS)` (never boolean `true`), with zero manual `X-Forwarded-For` parsing across `apps/api/src/`. Covered by `http-security.spec.ts` forged leftmost XFF throttle test. |
| `SEC-13` | Anti-Sybil Reputation Controls & Cross-Account IDOR Suite | **Medium** | `apps/api/src/validation/validation.service.ts`, `apps/api/src/security/idor-and-sybil.spec.ts` | **Fixed** | `cd7db09` — Blocked normalized duplicate feedback (`409 DUPLICATE_FEEDBACK_TEXT` within campaign/24h), dampened reciprocal `A<->B` 7-day reputation farming rings (`0` bonus Rep + `AuditLog`), enforced 24h `100` Rep velocity cap, and added 6-test cross-account IDOR & Sybil suite (`idor-and-sybil.spec.ts`). |
| `SEC-14` | Fail-Closed Prod Boot & Read-Endpoint DoS Caps | **Medium** | `packages/validators/src/index.ts`, `apps/api/src/main.ts`, `apps/api/src/{validation,users,projects,ideas,search}/*` | **Fixed** | `07faba3` — Rejected prod dev-placeholder `SESSION_SECRET` and wildcard `*` in `WEB_ORIGIN`/`CORS_ORIGIN`; capped `paginationQuerySchema.limit` (`<= 50`), clamped list service `take <= 50` and `getLeaderboard` `take: 2000`, and added `@Throttle(60/60s)` on heavy/public GET routes. Covered in `env.spec.ts`, `zod-validation.pipe.spec.ts`, `validation.service.spec.ts`. |

---

## Remaining Accepted / Deferred Items (Unchanged Scope)

| Item | Severity | Reason / Mitigation Status | Status |
| :--- | :--- | :--- | :--- |
| `zod@3.24.1` (`GHSA-mrhx-c7xc-m3w5`) | **High** (Dependency) | Requires major upgrade to Zod `4.6.6+` across validators/contracts/web; risk mitigated by `BODY_LIMIT='256kb'` and strict `.max()` array/string bounds on every schema. | `Pending` (Major upgrade backlog) |
| `multer` (3 advisories), `playwright`, `glob`, `picomatch`, `tmp`, `vite` | **High** (Dependency) | `multer` is transitive via `@nestjs/platform-express` with `0` multipart upload endpoints (`0` reachable routes); remaining 5 are dev/test CLI dependencies not executed in production runtime. | `Not Applicable` |
| GitHub Actions third-party action SHA pinning (`.github/workflows/ci.yml`) | **Low** | Deferred outside runtime code to avoid disrupting CI workflow triggers without maintainer verification; `.github/dependabot.yml` monitors `github-actions`. | `Pending` (CI hardening backlog) |
| Legacy `apps/web` `/profile` delete modal `confirmEmail` UI for OAuth-only users | **Low** | Backend `DELETE /api/v1/auth/account` and `deleteAccountSchema` support `confirmEmail` now; web UI form update deferred out of security-only scope so UI/UX remains untouched. | `Pending` (Minor UX follow-up) |

---

## Verification Evidence (Post-Final Edit)

- **`pnpm audit --audit-level=high`**: `0` Critical, `9` High (`multer` unreachable, `5` dev-only tools, `zod` major-gated backlog), `24` Moderate, `6` Low (`39` total).
- **Direct Package Typechecks (`NODE_OPTIONS='--max-old-space-size=1024 --max-semi-space-size=8'`)**:
  - `@innovanta/validators`: PASS
  - `@innovanta/api-contracts`: PASS
  - `@innovanta/ui`: PASS
  - `@innovanta/worker`: PASS
  - `@innovanta/api`: PASS
  - `@innovanta/web`: PASS
- **Unit & Security Regression Suites**:
  - `@innovanta/ui test`: `1` file, `9/9` passed
  - `@innovanta/worker test`: `1` file, `4/4` passed
  - `@innovanta/api test` (`--maxWorkers=1 --pool=forks --no-file-parallelism`): `29` files, `112/112` passed
- **Production Builds**:
  - `@innovanta/api build` (`nest build`): PASS
  - `@innovanta/web build` (`next build`, `NEXT_PUBLIC_API_URL=/api/v1`, `API_INTERNAL_URL=http://localhost:4000`, `NEXT_PUBLIC_REALTIME_URL=http://localhost:4000`): PASS (`22/22` routes + `34.7 kB` Edge `middleware`)
- **Live `:4000` + `:3000` Nonce CSP, Security Header & Playwright Check (`FDK-SEC-002`)**:
  - Consecutive `GET http://localhost:3000/` checks returned distinct nonces (`Tns97sVSAXQbNPb43vVbLQ==` vs `onGsOvnmcMmqR/GmvN6mkQ==`) with `script-src 'self' 'nonce-...' 'strict-dynamic'` (zero `'unsafe-inline'` / `'unsafe-eval'`).
  - Playwright headless Chromium across `/`, `/validate`, `/discover`, `/auth`: verified `dark->light` theme toggle, `consoleErrors=0`, `pageErrors=0`, `cspViolations=0`.
  - `e2e/ui-responsive.spec.ts`: `1/1` passed (`13.2s`).

---

## Pre-Deploy Checklist (Vercel + Render + Neon + Upstash)

1. Confirm Render (`apps/api`) environment variables are set: `NODE_ENV=production`, `DATABASE_URL` (Neon pooled), `REDIS_URL` (Upstash TLS `rediss://`), `SESSION_SECRET` (`>= 32` chars, mandatory for Proof Seal & sessions — prod fails closed if missing), `WEB_ORIGIN`, `WEB_PUBLIC_URL`, `API_PUBLIC_URL`.
2. Confirm Vercel (`apps/web`) sets `NEXT_PUBLIC_API_URL=/api/v1`, `API_INTERNAL_URL=https://<render-api-domain>`, and `NEXT_PUBLIC_REALTIME_URL=https://<render-api-domain>` so browser requests flow through `'self'` and satisfy `connect-src 'self' https: ws: wss:`.
3. Confirm OAuth redirect URIs registered on Google Cloud & GitHub match `${WEB_PUBLIC_URL}/api/v1/auth/oauth/{google|github}/callback` and `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` request only `read:user user:email`.

## Manual Owner Checklist

- [ ] Review commits on `security-hardening` (`git log main..security-hardening --oneline`).
- [ ] Run Playwright E2E against staging/local clean DB before promoting `security-hardening` -> `main`.
- [ ] Pin third-party GitHub Action versions in `.github/workflows/ci.yml` to full commit SHAs during next CI maintenance window.
- [ ] Schedule Zod v4 migration (`GHSA-mrhx-c7xc-m3w5`) cleanly as a dedicated dependency sprint.
- [ ] Expose UI triggers in `/profile` for the new `GET /api/v1/auth/export` JSON download and OAuth `confirmEmail` account deletion flow when ready.
