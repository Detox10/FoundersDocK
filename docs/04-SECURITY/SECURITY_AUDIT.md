# INNOVANTA 2.0 — Security Audit & Dependency Reconciliation (`INNO-P0-001`)

> **Audit Basis:** Direct inspection of `apps/api/src/**`, `packages/validators/src/index.ts`, `pnpm-workspace.yaml`, and live `pnpm audit --json` runs on `2026-12-05`. Never cite external live HTTP checks (`NOT VERIFIED` from this host due to sandbox TLS root error `SEC_E_UNTRUSTED_ROOT`).

## 1. Dependency Vulnerability Reconciliation Timeline
| Milestone / Date | Critical | High | Moderate | Low | Total | Notes |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `PROD-007` (`docs/security-hardening-report.md`) | `9` | `31` | `47` | `10` | `97` | Pre-upgrade (`next@15.1.6`, `vitest@2.1.8`) |
| `PROD-009` (`docs/production-readiness-report.md`) | `4` | `17` | `27` | `7` | `55` | Upgraded `next` `15.1.6 -> 15.5.29` ("4 critical advisories" origin) |
| `PROD-010` (`2026-11-27`) | `0` | — | — | — | `51` | Upgraded `vitest@3.2.6` + `tinypool: "2.1.2"` (`0 critical` at that date) |
| `INNO-AUD-001` (`2026-12-05` pre-fix) | `1` | `19` | `28` | `7` | `55` | New critical Windows `cross-spawn@7.0.6` (`devOnly`) + new `ws`/`zod`/`body-parser` advisories |
| **`INNO-P0-001` (`2026-12-05` post-fix)** | **`0`** | **`9`** | **`23`** | **`6`** | **`38`** | **`pnpm-workspace.yaml` overrides applied (`pnpm audit --audit-level=critical` exits `0`)** |

### Overrides Applied in `pnpm-workspace.yaml`
`cross-spawn: ">=7.1.0 <8.0.0"`, `body-parser: ">=1.20.9 <2.0.0"`, `ws: ">=8.23.0 <9.0.0"`, `"express>path-to-regexp": ">=0.1.13 <0.2.0"`, `lodash: ">=4.18.1 <5.0.0"`, `js-yaml: ">=4.3.2 <5.0.0"`, `postcss: ">=8.5.18 <9.0.0"` (alongside existing `tinypool: "2.1.2"`).
*(Note: `pnpm@11.24.0` ignores `package.json -> pnpm.overrides` and reads `overrides:` strictly from `pnpm-workspace.yaml`. Scoped `"express>path-to-regexp"` was used so Express 4 receives `0.1.13` while `@nestjs/swagger` retains `3.x` for OpenAPI path parsing.)*

### Remaining `9` High Advisories Post-Fix (`INNO-P0-001`)
**Runtime-flagged (`5` advisories across 3 packages):**
1. **`multer@1.4.4-lts.1`** (`GHSA-4pg4-qvpc-4q3h`, `GHSA-g5hg-p3ph-g8qg`, `GHSA-fjgf-rc76-4x9p`, patched `>=2.0.0/2.0.1/2.0.2`): Pulled transitively by `@nestjs/platform-express@10.4.15`. Mitigated at runtime because **0 multipart/upload endpoints exist** (`MATCHES=0` across 137 source files).
2. **`zod@3.24.1`** (`GHSA-mrhx-c7xc-m3w5`, patched `>=4.6.6` major upgrade): Direct dependency of `@innovanta/validators`. Mitigated in beta by bounded `.max()` schemas and Express `BODY_LIMIT=1mb`; v4 upgrade deferred to `v0.2.0`.
3. **`playwright@1.49.1`** (`GHSA-7mvr-c777-76hp`, patched `>=1.55.1`): Listed with `dev: false` by `pnpm audit` via `@playwright/test`, used strictly as E2E test harness (never imported in API/Web runtime code).

**devOnly (`4` advisories):**
4. `glob@10.4.5` (`GHSA-5j98-mcp5-4vw2`, patched `>=12.0.0`, via `@nestjs/cli`)
5. `picomatch@4.0.1` (`GHSA-c2c7-rcm5-vvqj`, patched `>=4.0.4`, via `@nestjs/cli`)
6. `tmp@0.0.33` (`GHSA-ph9p-34f9-6g65`, patched `>=0.2.6`, via `@nestjs/cli`)
7. `vite@5.4.21` (`GHSA-587h-7wmj-h5pm`, patched `>=6.4.4` major, via `vitest`)

## 2. Application Security Controls & Open Operational Items
- **Verified Controls:** Async Argon2id (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`), SHA-256 session token hashes with 7d absolute / 24h idle TTLs, CSRF double-submit + `WEB_ORIGIN` guard (`csrf.guard.ts`), Helmet CSP in prod (`main.ts:14-18`), Redis/memory throttling (`120/60s` global, `10/60s` auth, `30/60s` `POST /auth/realtime-token`, `5/60s` reset), fail-closed `SessionAuthGuard`, `AdminRoleGuard` on `/health/metrics`, RBAC (`MODERATOR`/`ADMIN`) + `AuditLog`, BOLA ownership checks across private projects, conversations, profiles, ideas, opportunities, and organizations, HTTP/HTTPS URL allowlisting (`safeHttpUrlSchema`).
- **Cross-Origin Realtime Ticket Security (`INNO-P0-004`):**
  - 32 random bytes (`hex`), hashed with SHA-256 before storage (`realtime:ticket:<sha256>`, never plaintext at rest).
  - Strict `30s` TTL (`REALTIME_TICKET_TTL_SECONDS = 30`) and atomic single-use consumption (`GETDEL` / `MULTI GET+DEL` in Redis; `delete` on read in bounded memory fallback).
  - Validates the backing database `Session` (`revokedAt === null`, unexpired, active user) on WebSocket handshake (`AuthService.authenticateSessionById`).
  - Accepted ONLY in Socket.IO `handshake.auth.token` (never query strings); `WEB_ORIGIN` check still executes first and disconnects mismatched origins even with a valid ticket.
  - Verified by 7 security assertions in `apps/api/src/realtime/realtime.spec.ts`.
- **Open Operational / Security Checks Before Public Beta:**
  - Verify live production TLS, CORS, Helmet CSP, `/api/v1` proxy headers, and cross-origin Socket.IO upgrade against deployed Render/Vercel (`NOT VERIFIED` locally due to sandbox cert chain).
  - Confirm `DATABASE_URL` / Neon PostgreSQL credentials, `REDIS_URL`, `SESSION_SECRET` (`>= 32` chars), and optional `RESEND_API_KEY` / `EMAIL_FROM` are rotated and scoped exclusively in Render/Vercel secret stores (`.env` files absent and ignored locally).
  - **Password Reset & Account Erasure (`FDK-SEC-001`):** Implemented optional Resend HTTP transport (`PasswordResetMailer` with `10s` `AbortController` timeout, `[DEV PASSWORD RESET]` stdout fallback in dev, and `503 ServiceUnavailableException` fail-closed gate when `NODE_ENV=production` lacks `RESEND_API_KEY`), single-use `30m` SHA-256 tokens stored in Prisma `PasswordResetToken` (never returned in HTTP JSON), same-password guard + session rotation on `POST /auth/change-password`, and atomic PII erasure (`email: deleted_<id>@deleted.foundersdock.invalid`, revoked `passwordHash`, `isActive: false`, `deletedAt`, scrubbed `Profile` + `visibility: 'PRIVATE'`, deleted sessions/reset tokens/notifications/pending connections, and cleared cookies) on `DELETE /api/v1/auth/account` (`7/7` tests in `apps/api/src/auth/auth.service.spec.ts`).

## 3. Validation Lab & Proof-of-Impact Security Controls (`INNO-UPG-003`)
- **Authorization & Anti-Abuse (`apps/api/src/validation/validation.service.ts`):**
  - Campaign creation, mission authoring, publishing (`>= 1` mission required), closing, submission review, and improvement logging enforce server-side `OWNER` or `MAINTAINER` membership checks on `projectId` (`403` otherwise).
  - Campaign creators and project `OWNER`/`MAINTAINER` members are blocked from self-testing (`403 SELF_TEST_FORBIDDEN`), self-reviewing (`403 SELF_REVIEW_FORBIDDEN`), and self-retesting (`403 SELF_RETEST_FORBIDDEN`).
  - Unverified `TestSubmission` records award `0` points; atomic `ReputationEvent` awards (`+10 VERIFIED_FEEDBACK`, `+5 IMPROVEMENT_RETESTED`) execute inside Prisma `$transaction` blocks backed by DB unique constraints (`@@unique([submissionId, type])`, `@@unique([improvementId, type])`) so repeated reviews or retests cannot double-award points.
  - Submissions endpoint is throttled at `20/60s`, user URLs (`targetUrl`, `evidenceUrl`, `releaseUrl`) enforce `http:`/`https:` via `optionalSafeHttpUrlSchema` + `safeExternalUrl`, and `GET /validation/impact/:identifier` reuses `UsersService.getPublicProfile` to enforce `PRIVATE` and `CONNECTIONS` visibility without exposing emails.
  - Verified by `6` security & anti-abuse tests in `apps/api/src/validation/validation.service.spec.ts`.

## 4. Trust & Hardening Controls (`FDK-TRUST-001`)
- **SSRF / XSS URL & Link Hygiene (`packages/validators/src/index.ts`, `apps/web/src/lib/url.ts`, `apps/api/src/main.ts`):**
  - Shared `safePublicUrlSchema` (aliased to `safeHttpUrlSchema`) restricts protocols to `http:`/`https:`, caps length at `2048` characters, forbids embedded username/password credentials, and blocks private/loopback/metadata/internal hostnames & IPs (`localhost`, `*.local`, `*.internal`, `::1`, `fc/fd*`, `fe80:*`, `::ffff:*`, `0.*`, `10.*`, `127.*`, `169.254.*`, `172.16-31.*`, `192.168.*`, `100.64-127.*`, single-label/numeric/hex hosts); client-side `safeExternalUrl()` enforces the same guards before rendering `<a href>`, alongside `rel="noopener noreferrer nofollow"`.
  - Helmet configures `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: strict-origin-when-cross-origin` while preserving `Cross-Origin-Resource-Policy: cross-origin` on `GET /api/v1/validation/badge/:username.svg`.
- **Active Session Inventory & Cross-Device Revocation (`apps/api/src/auth/`):**
  - `GET /api/v1/auth/sessions` returns non-secret metadata (`id`, `deviceLabel`, `userAgent`, `lastSeenAt`, `expiresAt`, `createdAt`, `isCurrent`); `DELETE /api/v1/auth/sessions/others` (`@Throttle 5/60s`) revokes all sessions except the caller's active `Session.id`; `DELETE /api/v1/auth/sessions/:id` returns `404` on foreign sessions and `400` if targeting the active session (`8/8` tests in `auth.service.spec.ts`).
- **Tamper-Evident Validation Proof Fingerprints (`apps/api/src/validation/validation.service.ts`):**
  - `GET /api/v1/validation/campaigns/:id/report` computes deterministic `HMAC-SHA256` (`SESSION_SECRET`) fingerprint `FDK-XXXX-XXXX-XXXX` over canonical campaign stats, severity counts, submission hashes, and improvement records; `GET /api/v1/validation/campaigns/:id/verify` validates supplied fingerprints with `crypto.timingSafeEqual` (`12/12` tests in `validation.service.spec.ts`).
