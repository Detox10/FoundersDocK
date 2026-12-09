# FoundersDocK Security Architecture & Threat Model

**Branch:** `security-hardening` | **Phase:** Phase 1 Baseline Audit | **Environment Scope:** Monorepo source, local Docker PostgreSQL 16 + Redis 7 (`127.0.0.1`), local CI config (zero production probing).

---

## 1. System Architecture & Trust Boundaries

```text
[1. Browser Untrusted Client]
   │  Cookies (__Host-innovanta_session / innovanta_session [HttpOnly], innovanta_csrf, innovanta_oauth_state)
   │  localStorage (fdk-theme, fdk-sidebar-collapsed, fdk-nav-mode, lasso layout, validate guide dismissal)
   │  HTTPS / Socket.IO (/realtime, single-use handshake.auth.token)
   ▼
[2. Next.js 15 App Router Server (apps/web)]
   │  No Next.js Middleware, No Server Actions ("use server" unused)
   │  API Rewrite Proxy: /api/v1/:path* -> API_INTERNAL_URL/api/v1/:path* (apps/web/next.config.mjs:10-18)
   ▼
[3. NestJS REST + WebSocket API (apps/api)]
   │  Global Guards: ThrottlerGuard (120/60s, Redis-backed), CsrfGuard (Origin + X-CSRF-Token)
   │  Helmet, ZodValidationPipe, ApiExceptionFilter (apps/api/src/main.ts:16-39)
   ├──────────────────────────────┬───────────────────────────────────┐
   ▼                              ▼                                   ▼
[4a. PostgreSQL 16 (Prisma)]   [4b. Redis 7 + BullMQ (apps/worker)]  [5. Third Parties]
   Sessions, Users, Profiles,     Cache, Throttler, Socket.IO         Google OAuth + UserInfo
   OAuthAccounts, CreditLedger,   Adapter, Realtime Tickets,          GitHub OAuth + REST API
   ReputationEvents, Cohorts      Outbox / Email / Weekly Digest      Resend HTTP Email API
```

### Trust Boundary Details

1. **Boundary A — Browser ↔ Next.js Server (`apps/web`)**
   - **Data crossing:** HTML, client bundles, theme/UI preferences in `localStorage` (`apps/web/src/components/AppShell.tsx:189-191`, `ThemeToggle.tsx:34`, `ProjectLassoCanvas.tsx:164,193`, `validate/page.tsx:241,755`), session cookies, user-supplied strings/URLs.
   - **Verified controls:**
     - **Fixed:** Theme FOUC script in `apps/web/src/app/layout.tsx:27,45` uses a static constant string (`dangerouslySetInnerHTML`) reading only `'dark' | 'light'` from `fdk-theme` (zero user input interpolation).
     - **Fixed:** No Next.js Server Actions (`"use server"`) are exposed (`0` matches in `apps/web/src`), reducing RSC Server Action attack surface alongside React `19.3.1` + Next `15.5.29` (Phase 0).
     - **Fixed:** External user links rendered in client components pass through `safeExternalUrl` (`apps/web/src/lib/url.ts:37-53`), blocking `javascript:`, credentials, and private IP literals.
   - **Pending gaps (Phase 2 candidates):**
     - **Pending:** `apps/web/next.config.mjs:4-19` defines **no HTTP security response headers** (`Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`). Helmet protects only Express responses on `apps/api`, not HTML/static pages served directly by `apps/web`.

2. **Boundary B — Next.js Rewrite Proxy ↔ NestJS API (`apps/api`)**
   - **Data crossing:** HTTP requests proxied via `/api/v1/:path*` (`apps/web/next.config.mjs:13-16`), `Origin`, `Cookie`, `X-CSRF-Token`, JSON payloads (`BODY_LIMIT` default `'1mb'`, `packages/validators/src/index.ts:383`), and Socket.IO WebSocket connections (`apps/api/src/realtime/realtime.gateway.ts:53-120`).
   - **Verified controls:**
     - **Fixed:** Express `trust proxy = 1` (`apps/api/src/main.ts:14`), strict CORS `credentials: true` against `WEB_ORIGIN` (`main.ts:27-38`), global `ThrottlerGuard` backed by `RedisThrottlerStorage` (`app.module.ts:31-60`), global `CsrfGuard` (`app.module.ts:60`, `auth/csrf.guard.ts:17-65`) validating `Origin` and `timingSafeEqual` double-submit `innovanta_csrf` cookie vs `X-CSRF-Token`.
     - **Fixed:** `SessionAuthGuard` (`auth/session-auth.guard.ts:18-36`) resolves opaque SHA-256-hashed session tokens against PostgreSQL `Session` with `deletedAt: null`, `isActive: true`, `revokedAt: null`, `30d` expiry, and `14d` idle window (`auth.constants.ts:5-7`).
     - **Fixed:** Socket.IO gateway validates `Origin` and authenticates via cookie or single-use 30s `handshake.auth.token` (never query strings, `realtime.gateway.ts:96-119`).
   - **Pending gaps (Phase 2 candidates):**
     - **Pending:** `CsrfGuard` (`apps/api/src/auth/csrf.guard.ts:32-44`) allows mutating requests that omit the `Origin` header when no session cookie is present (relying on `@Throttle`) and does not fall back to verifying `Referer` when `Origin` is stripped.
     - **Pending:** Global JSON body limit defaults to `'1mb'` (`packages/validators/src/index.ts:383`), larger than required by current strict Zod schemas (<= ~10 KB).
     - **Pending:** `AdminRoleGuard` (`session-auth.guard.ts:57-68`) strictly checks `'ADMIN'` on `/health/metrics`, while moderation endpoints delegate `['MODERATOR', 'ADMIN']` enforcement to `ModerationService.requireAdmin()` (`moderation.service.ts:115-121`) rather than declarative route guards.

3. **Boundary C — NestJS API ↔ PostgreSQL 16 (Prisma) & Redis / BullMQ (`apps/worker`)**
   - **Data crossing:** Parameterized Prisma queries, encrypted OAuth access tokens (`OAuthAccount.accessTokenEnc`), hashed session/reset tokens (`Session.tokenHash`, `PasswordResetToken.tokenHash`), Argon2id `User.passwordHash`, email/outbox/digest queue jobs (`apps/worker/src/worker.ts:58-82`).
   - **Verified controls:**
     - **Fixed:** Passwords hashed via Argon2id (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`, `auth.service.ts:43-50`). Session & password reset tokens stored as SHA-256 digests (`auth.constants.ts`/`auth.service.ts`).
     - **Fixed:** OAuth access tokens encrypted at rest via AES-256-GCM (`v1:iv:tag:cipher`) keyed with SHA-256 domain-separated `SESSION_SECRET` (`oauth.service.ts:79-83,133-153`).
     - **Fixed:** Campaign creation uses atomic conditional balance decrement (`where: { id: actorId, creditBalance: { gte: 1 } }`, `validation.service.ts:442-447`).
     - **Fixed:** Public badges (`escapeXml` in `validation.service.ts:152-160`) and emails (`escapeEmailHtml` in `email.service.ts:7-14`) HTML/XML-escape dynamic content.
   - **Pending gaps (Phase 2 candidates):**
     - **Pending:** `computeProofFingerprint` (`apps/api/src/validation/validation.service.ts:134`) uses an inline fallback string `'dev-local-fallback-proof-secret'` if `SESSION_SECRET` is missing (whereas `oauth.service.ts:73-75` explicitly throws in `NODE_ENV === 'production'`); should enforce parity fail-closed behavior in `production`.
     - **Pending:** `ValidationService.verifyCampaignProof` (`validation.service.ts:1333-1359`) returns the computed `expected` fingerprint string even when `valid === false`. Verify intended public vs secret-oracle semantics in Phase 2.

4. **Boundary D — NestJS API & Worker ↔ Third Parties (Google OAuth, GitHub REST API, Resend)**
   - **Data crossing:** OAuth authorization redirects, token exchanges, user email/profile fetches, GitHub repo listing, transactional Resend emails.
   - **Verified controls:**
     - **Fixed:** OAuth state cookie (`innovanta_oauth_state`) uses `HttpOnly; SameSite=Lax; Path=/; Max-Age=600` (`Secure` in prod) with HMAC-SHA256 signature verification (`timingSafeEqual`) + PKCE `S256` for Google (`oauth.service.ts:170-268`).
     - **Fixed:** GitHub OAuth requests read-only minimal scopes (`read:user user:email`, `oauth.service.ts:281`); account auto-linking strictly requires verified provider email (`email_verified === true` on Google, `verified === true` on GitHub).
     - **Fixed:** GitHub username input strictly constrained to `^[a-zA-Z0-9-]{1,39}$` (`packages/validators/src/index.ts:593`), preventing path traversal into `https://api.github.com/users/:username/repos` (`projects.service.ts:381`).
     - **Fixed:** `EmailService` sets an explicit `10_000ms` `AbortController` timeout (`email.service.ts:53-77`).
   - **Pending gaps (Phase 2 candidates):**
     - **Pending:** Outbound `fetch()` calls in `apps/api/src/projects/projects.service.ts:396` and `apps/api/src/auth/oauth.service.ts:312,332,390,418-419` lack `AbortController` timeouts (slow upstream responses can tie up request slots up to `REQUEST_TIMEOUT_MS`).
     - **Pending:** OAuth `innovanta_oauth_state` cookie is cleared on HTTP callback (`Max-Age=0`), but does not track single-use nonce consumption (`jti` in Redis `GETDEL`) to prevent same-browser callback replay within the 10-minute window.
     - **Pending:** `importGithubRepoItemSchema.repoUrl` accepts any `safePublicUrlSchema` URL (`packages/validators/src/index.ts:598`) without enforcing `github.com` host allowlist when importing GitHub repositories.

---

## 2. Web Route Inventory (`apps/web/src/app`)

All 21 user-facing routes are Client-interactive pages calling NestJS `/api/v1/*` via `apiFetch` (`credentials: 'include'`) and handling unauthenticated state via `<AuthPromptCard />` or read-only public views (`0` Server Actions):

| Route | Source File | Auth Posture | Sensitive Data / Security Notes |
| :--- | :--- | :--- | :--- |
| `/` | `apps/web/src/app/page.tsx` | Public | Static SSR marketing + sample cohort data (`[sample data]`); skip-link + token theme |
| `/auth` | `apps/web/src/app/(shell)/auth/page.tsx` | Public | Login, register, forgot/reset password, OAuth redirect links; strips OAuth setup hints off localhost |
| `/onboarding` | `apps/web/src/app/(shell)/onboarding/page.tsx` | Auth-gated UI | Saves handle/skills via authenticated `PATCH /profiles/me` |
| `/feed` | `apps/web/src/app/(shell)/feed/page.tsx` | Mixed (Public read / Auth write) | Reads public ideas/projects; publishes ideas & comments when signed in |
| `/discover` | `apps/web/src/app/(shell)/discover/page.tsx` | Mixed (Public read / Auth connect) | Excludes self (`users.service.ts`); honors profile visibility |
| `/validate` | `apps/web/src/app/(shell)/validate/page.tsx` | Mixed (Public list / Auth sprint & review) | Triggers credits, findings, reviews, retests (`401` handled cleanly when signed out) |
| `/workspace` | `apps/web/src/app/(shell)/workspace/page.tsx` | Auth-gated UI | Owned/member projects, Kanban tasks, GitHub repo import modal |
| `/showcase` | `apps/web/src/app/(shell)/showcase/page.tsx` | Mixed (Public read / Auth publish) | External links sanitized via `safeExternalUrl` |
| `/leaderboard` | `apps/web/src/app/(shell)/leaderboard/page.tsx` | OptionalAuth / Public | Only `PUBLIC` profiles shown (`validation.service.ts:1036,1082`) |
| `/cohorts` | `apps/web/src/app/(shell)/cohorts/page.tsx` | Auth-gated UI | Organizer cohort creation + invite-code join |
| `/cohorts/[slug]` | `apps/web/src/app/(shell)/cohorts/[slug]/page.tsx` | OptionalAuth / Public | Owner sees invite code; public judges see only aggregate readiness |
| `/report/[campaignId]` | `apps/web/src/app/(shell)/report/[campaignId]/page.tsx` | OptionalAuth / Public | Guards `DRAFT` campaigns and `isPrivate` projects (`403` server-enforced) |
| `/u/[username]` | `apps/web/src/app/(shell)/u/[username]/page.tsx` | OptionalAuth / Public | Redacts email; honors `ProfileVisibility` (`PUBLIC` vs `CONNECTIONS` vs `PRIVATE`) |
| `/profile` | `apps/web/src/app/(shell)/profile/page.tsx` | Auth-gated UI | Active sessions list, password change, email prefs, referral link, account deletion |
| `/messages` | `apps/web/src/app/(shell)/messages/page.tsx` | Auth-gated UI | Direct threads + Socket.IO single-use ticket auth |
| `/notifications` | `apps/web/src/app/(shell)/notifications/page.tsx` | Auth-gated UI | In-app notifications (`read`, `read-all`) |
| `/network` | `apps/web/src/app/(shell)/network/page.tsx` | Auth-gated UI | Connection requests (accept, reject, cancel, remove) |
| `/opportunities` | `apps/web/src/app/(shell)/opportunities/page.tsx` | Mixed (Public read / Auth apply) | Applicant list gated to opportunity owner (`opportunities.controller.ts:70`) |
| `/organizations` | `apps/web/src/app/(shell)/organizations/page.tsx` | Mixed (Public read / Auth manage) | Org creation + member management |
| `/mentors` | `apps/web/src/app/(shell)/mentors/page.tsx` | Mixed (Public list / Auth request) | Mentorship session booking + accept/decline |
| `/moderation` | `apps/web/src/app/(shell)/moderation/page.tsx` | Authenticated (`MODERATOR`/`ADMIN` for queue) | Any user may submit reports (`POST /reports`); queue requires `MODERATOR`/`ADMIN` |

---

## 3. Backend API Controller & Auth Inventory (`apps/api/src`)

Global prefix: `/api/v1` (`apps/api/src/main.ts:26`). Every route inherits `ThrottlerGuard` (`120 req/60s`) and `CsrfGuard`.

| Controller (`file:line`) | Prefix | Route Auth Breakdown | Key Throttles & Notes |
| :--- | :--- | :--- | :--- |
| `HealthController` (`health/health.controller.ts:8`) | `/health` | Public: `GET /`, `GET /live`, `GET /ready`<br>Admin: `GET /metrics` (`SessionAuthGuard, AdminRoleGuard`, `:31`) | Metrics gated strictly to `ADMIN` role |
| `AuthController` (`auth/auth.controller.ts:55`) | `/auth` | Public: `GET /csrf`, `POST /register`, `POST /login`, `POST /logout`, `POST /forgot-password`, `POST /reset-password`, `POST /password-reset/{request,confirm}`<br>Auth: `GET /me`, `GET /sessions`, `DELETE /sessions/{others,:id}`, `POST /change-password`, `DELETE /account`, `POST /realtime-token` | `@Throttle`: `10/60s` (register/login), `5/60s` (password reset, change-password, sessions/others), `3/300s` (delete account), `30/60s` (realtime-token) |
| `OAuthController` (`auth/oauth.controller.ts:17`) | `/auth` | Public: `GET /providers`, `GET /oauth/google`, `GET /oauth/google/callback`, `GET /oauth/github`, `GET /oauth/github/callback` | `@Throttle(20/60s)` on all 4 OAuth flow routes; HMAC state cookie + `redirectTo` locked to env origin |
| `UsersController` (`users/users.controller.ts:14`) | `/profiles` | OptionalAuth: `GET /`, `GET /:identifier`<br>Auth: `GET /me`, `PATCH /me` | Enforces `ProfileVisibility` and excludes deleted users |
| `IdeasController` (`ideas/ideas.controller.ts:29`) | `/ideas` | Public: `GET /`<br>OptionalAuth: `GET /:id`<br>Auth: `POST /`, `PATCH /:id`, `POST /:id/comments` | Draft visibility + ownership enforced in service |
| `ProjectsController` (`projects/projects.controller.ts:38`) | `/projects` | OptionalAuth: `GET /`, `GET /:id`<br>Auth: `GET /github/repos`, `POST /github/import`, `POST /`, `POST /:id/members`, `DELETE /:id/members/:userId`, `POST\|PATCH` tasks & milestones | `isPrivate` checks project membership (`projects.service.ts:122-130`); manager checks on mutations |
| `ValidationController` (`validation/validation.controller.ts:43`) | `/validation` | Public: `GET /campaigns/:id/badge.svg`, `GET /badge/:username.svg`<br>OptionalAuth: `GET /campaigns`, `GET /campaigns/:id`, `report`, `verify`, `triage`, `impact/:identifier`, `leaderboard`<br>Auth: `POST /campaigns`, `missions`, `publish`, `close`, `submissions`, `improvements`, `retest`, `PATCH /submissions/:id/review`, `GET /credits`, `GET /momentum` | `@Throttle(20/60s)` on `POST /campaigns/:id/submissions`; server-enforced self-test / self-review / self-retest blocks |
| `CohortsController` (`cohorts/cohorts.controller.ts:14`) | `/cohorts` | OptionalAuth: `GET /:slug`<br>Auth: `POST /`, `GET /`, `POST /join` | Enforces `403` on non-owner cohort join and hides non-owner invite codes |
| `ConnectionsController` (`connections/connections.controller.ts:27`) | `/connections` | Auth (class-level `SessionAuthGuard`): `GET /`, `POST /`, `POST /:id/{accept,reject,cancel}`, `DELETE /:id` | Participant authorization checked per action |
| `MessagingController` (`messaging/messaging.controller.ts:28`) | `/conversations` | Auth (class-level `SessionAuthGuard`): `GET /`, `POST /`, `GET\|POST /:id/messages`, `POST /:id/read` | Strict `ConversationMember` participant enforcement |
| `NotificationsController` (`notifications/notifications.controller.ts:14`) | `/notifications` | Auth (class-level `SessionAuthGuard`): `GET /`, `PATCH /:id/read`, `POST /read-all`, `GET\|PATCH /preferences`, `POST /digest/preview` | Scoped strictly to `user.id` |
| `OpportunitiesController` (`opportunities/opportunities.controller.ts:29`) | `/opportunities` | Public: `GET /`<br>OptionalAuth: `GET /:id`<br>Auth: `POST /`, `POST\|GET /:id/applications`, `PATCH /:id/applications/:applicationId` | Owner-only access to review applications |
| `OrganizationsController` (`organizations/organizations.controller.ts:26`) | `/organizations` | Public: `GET /`<br>Auth: `POST /`, `POST /:id/members` | Owner/Admin checks on membership additions |
| `MentorshipController` (`mentorship/mentorship.controller.ts:26`) | `/` | Public: `GET /mentors`<br>Auth: `GET\|POST /mentorships`, `POST /mentorships/:id/{accept,decline}` | Mentor/mentee role verification on accept/decline |
| `ShowcaseController` (`showcase/showcase.controller.ts:26`) | `/showcases` | Public: `GET /`, `GET /:id`<br>Auth: `POST /`, `POST /:id/feedback` | URLs validated with `safePublicUrlSchema` |
| `SearchController` (`search/search.controller.ts:9`) | `/search` | OptionalAuth: `GET /` | Bounded `limit <= 50` and `q <= 100` |
| `ModerationController` (`moderation/moderation.controller.ts:27`) | `/` | Auth (class-level `SessionAuthGuard`): `POST /reports`<br>Moderator/Admin (service-checked): `GET\|PATCH /moderation/reports*`, `GET /moderation/audit-logs` | Enforces `['MODERATOR', 'ADMIN']` via `AuthorizationPolicy.assertRole` |

---

## 4. Critical Assets, Threat Actors & Top Abuse Scenarios

### Critical Assets
1. User credentials (`User.email`, `User.passwordHash`, `PasswordResetToken.tokenHash`)
2. Active session tokens & CSRF cookies (`Session.tokenHash`, `__Host-innovanta_session`, `innovanta_csrf`)
3. Encrypted GitHub OAuth read tokens (`OAuthAccount.accessTokenEnc`) & `SESSION_SECRET` / `RESEND_API_KEY`
4. Integrity-sensitive ledgers (`CreditLedger`, `User.creditBalance`, `ReputationEvent`, `TestSubmission`, `ImprovementRecord`, Proof Seal HMACs)
5. Private workspace/project tasks, direct messages (`Message`), private validation drafts (`TestCampaign`), and private profiles

### Priority Threat & Abuse Matrix

| Threat / Attack Vector | Target / Boundary | Current Control Status | Phase 2 Verification & Hardening Target |
| :--- | :--- | :--- | :--- |
| **RSC / React CVE-2025-55182 & Supply Chain** | Next.js / React runtime & CI/CD | **Fixed (Phase 0):** `react`/`react-dom` bumped `19.0.0 -> 19.3.1`, `next@15.5.29`, `.github/dependabot.yml` added, `ci.yml` uses `--frozen-lockfile`. Dev/transitive advisories (`9` high, `24` mod) remain. | Keep React/Next updated; plan major-version evaluation for NestJS/Zod/Multer; pin GitHub Actions to commit SHAs in non-proxied environment. |
| **Missing Web CSP / Security Headers** | `apps/web` HTML & assets | **Pending:** `apps/web/next.config.mjs` serves no CSP, `X-Frame-Options`, `X-Content-Type-Options`, or `Referrer-Policy`. | Add strict Next.js security headers & Content-Security-Policy compatible with inline theme init (`sha256` hash / nonce) and Socket.IO/OAuth. |
| **OAuth CSRF / Replay / Token Encryption** | `OAuthController` & `OAuthService` | **Partial (`Fixed` encryption & signed state; `Pending` single-use state):** AES-256-GCM + verified-email-only auto-link; 10m state cookie lacks server-side single-use consumption; outbound `fetch` lacks `AbortController` timeout. | Enforce single-use OAuth state nonce consumption via Redis `CacheService` / `GETDEL`; add `AbortController` timeouts on Google/GitHub `fetch()`. |
| **SSRF / Unsafe URL Import** | `ProjectsService.listGithubRepos` / `importGithubRepos`, URL inputs | **Fixed (URL validator):** `safePublicUrlSchema` + `safeExternalUrl` block private IPs, hex/int IPs, localhost, credentials, `javascript:`.<br>**Pending:** `ProjectsService.listGithubRepos` `fetch()` lacks timeout; `importGithubRepoItemSchema.repoUrl` accepts arbitrary public hosts outside `github.com`. | Add `AbortController` timeout on GitHub API `fetch()`; tighten `importGithubRepoItemSchema.repoUrl` validation cleanly if appropriate without breaking tests. |
| **IDOR & Private Data Leakage** | Private projects, Draft campaigns, DMs, Profiles, Reports, Cohorts | **Fixed (verified in specs):** `SessionAuthGuard` + `AuthorizationPolicy` + `owasp-security.spec.ts` cover cross-user access; `getCampaignReport`/`getCampaignById` check `DRAFT` & `isPrivate`; `UsersService` enforces `ProfileVisibility`. | Expand negative tests in Phase 2 covering Cohort invite codes, GitHub OAuth disconnected state, Proof Seal tampering, and Moderation RBAC edge cases. |
| **Reputation & Credit Ledger Gaming** | `ValidationService` (`+10`/`+5` Rep, credits, referrals) | **Fixed:** `SELF_TEST_FORBIDDEN`, `SELF_REVIEW_FORBIDDEN`, `SELF_RETEST_FORBIDDEN`, atomic `creditBalance >= 1` decrement, single-payout `referralRewarded`. | Concurrency / race regression test for duplicate campaign/review/retest requests under simultaneous calls; fail closed if `SESSION_SECRET` missing in Proof Seal prod. |
| **Auth Brute-Force, Enumeration & Session Hijacking** | `AuthController` / `AuthService` | **Fixed:** Argon2id (`19456` KiB), `HttpOnly; SameSite=Lax`, `__Host-` + `Secure` in prod, SHA-256 token hashing, `@Throttle(10/60s)` login, constant forgot-password response, session revocation. | Evaluate per-account/IP progressive backoff or Redis lockout counter on repeated failed logins + verify `login` error parity for `OAUTH_ONLY_ACCOUNT` enumeration tradeoffs. |
| **DoS / Slowloris / Oversized Payloads** | `apps/api/src/main.ts` | **Fixed:** Express `requestTimeout` (`30s`), Redis `ThrottlerGuard`, Zod max-length constraints.<br>**Pending:** Default `BODY_LIMIT` `'1mb'`; unauthenticated mutating routes with absent `Origin` skip double-submit check when `!sessionCookie`. | Verify `BODY_LIMIT` sizing and tighten external API timeouts (`OAuthService`, `ProjectsService`). |
