# INNOVANTA 2.0 — OWASP ASVS & API Security Hardening Report (`PROD-007`)

## 1. Threat Model (Updated for Realtime, Worker, Cache & Search)
- **Trust Boundaries:** Browser (`apps/web`, `http://localhost:3000`) <-> NestJS API (`apps/api`, `/api/v1` + `/realtime` Socket.IO) <-> PostgreSQL 16 + Redis 7 <-> Independent BullMQ Worker (`apps/worker`).
- **Primary Threats Mitigated:** Broken Object Level Authorization (BOLA/IDOR), session hijacking/fixation, CSRF, stored XSS via dangerous URL schemes (`javascript:`, `data:`, `vbscript:`), cross-origin WebSocket hijacking, unauthorized room subscription, cache poisoning/cross-user leakage, brute-force credential stuffing, and unauthenticated operational telemetry exposure.

## 2. Attack Surface Inventory
- **HTTP API (`/api/v1`):** Auth (`/auth/*`), Profiles (`/profiles/*`), Connections (`/connections/*`), Ideas (`/ideas/*`), Projects (`/projects/*`), Opportunities (`/opportunities/*`), Messaging (`/conversations/*`), Notifications (`/notifications/*`), Moderation (`/moderation/*`), Showcase (`/showcase/*`), Mentorship (`/mentorship*`), Organizations (`/organizations/*`), Search (`/search`), Health (`/health`, `/health/live`, `/health/ready`, `/health/metrics`).
- **WebSocket (`/realtime`):** Handshake cookie authentication; `conversation:join` / `conversation:leave`; outbound `notification:new`, `message:new`, `message:read`.
- **Worker Queues (`apps/worker`):** `outbox-relay`, `maintenance`, `email-delivery`.
- **Cache & Storage:** Redis cache-aside (`innovanta:v1:*`) strictly limited to public non-sensitive reads; PostgreSQL via parameterized Prisma queries.

## 3. Security Test Matrix
All 14 critical OWASP ASVS / API Security Top 10 cases are automated in `innovanta-monorepo/apps/api/src/security/owasp-security.spec.ts` (complementing `innovanta-monorepo/apps/api/src/security/http-security.spec.ts` and `innovanta-monorepo/apps/api/src/realtime/realtime.spec.ts`):
- Private profile IDOR -> `403`
- Idea modification IDOR -> `403`
- Private conversation read/send IDOR -> `403`
- Private project view & task creation by non-member -> `403`
- Opportunity application status update by non-poster -> `403`
- `MEMBER` access to `/moderation/reports` and `/health/metrics` -> `403` (`ADMIN` -> `200`)
- Unauthorized Socket.IO `conversation:join` -> `FORBIDDEN`; cross-origin Socket.IO handshake -> disconnected
- Non-`OWNER`/`ADMIN` organization member addition -> `403`
- Forged, expired, idle-expired, and revoked session cookies -> `401`
- Missing/mismatched CSRF token or invalid `Origin` -> `403`
- Dangerous URL schemes (`javascript:`, `data:`, `vbscript:`) and malformed UUIDs -> `400`
- Oversized JSON payload exceeding `BODY_LIMIT` -> `413`
- Brute-force `POST /auth/login` -> `429 Too Many Requests`
- Duplicate connection requests & opportunity applications -> `409 Conflict`

## 4. Confirmed Vulnerabilities Found & Remediations Applied
1. **Unauthenticated Operational Telemetry (`GET /api/v1/health/metrics`) — Medium:** Previously exposed request latency percentiles and cache hit/miss counters without authentication. Remediated in `innovanta-monorepo/apps/api/src/health/health.controller.ts` and `innovanta-monorepo/apps/api/src/health/health.module.ts` with `SessionAuthGuard` + `AuthorizationPolicy.assertRole(user.role, ['ADMIN'])`.
2. **Permissive URL Scheme Validation (Stored XSS Risk) — High:** `z.string().url()` previously accepted non-HTTP(S) schemes such as `javascript:` or `data:`. Remediated in `innovanta-monorepo/packages/validators/src/index.ts` via `safeHttpUrlSchema` / `optionalSafeHttpUrlSchema` enforcing `http:` / `https:` across `websiteUrl`, `avatarUrl`, `portfolioUrl`, and `evidenceUrl`.
3. **Permissive WebSocket CORS (`origin: true`) — Medium:** `RealtimeGateway` previously allowed arbitrary origins on Socket.IO CORS. Remediated in `innovanta-monorepo/apps/api/src/realtime/realtime.gateway.ts` to strictly enforce `WEB_ORIGIN` in both `@WebSocketGateway` CORS and `handleConnection` handshake validation.
4. **Logger & Secret Hygiene Audit — Verified Clean:** Audited all `console.*` and `Logger` calls across `apps/api/src`, `apps/worker/src`, and `apps/web/src`; zero passwords, session cookies, reset tokens, CSRF tokens, or DB/Redis connection strings are logged.

## 5. Dependency Audit Summary (`pnpm audit`)
- Executed `pnpm audit` inside `innovanta-monorepo/`: `97` advisories (`9` critical, `31` high, `47` moderate, `10` low), concentrated in `next@15.1.6` (patched in `>=15.1.11` / `>=15.5.29`), `vitest@2.1.8` / `vite` / `tinypool` (dev/test tooling, patched in `vitest >=3.2.6` / `4.1.12`), `@nestjs/common@10.4.15` / `@nestjs/core@10.4.15` (`10.4.16` / `11.1.18`), `multer`, `zod` (`>=4.6.6`), `body-parser`, `qs`, `lodash`, and `glob`.
- Major/breaking framework upgrades (`next@15.1.6 -> 15.5.29`, `vitest@2.1.8 -> 4.1.12`, `@nestjs/core@10 -> 11`, `zod@3 -> 4`) are deferred as tracked residual risks pending Product Owner upgrade authorization.

## 6. File Upload Security Policy (Future S3 Activation)
- No file upload endpoints are active in `innovanta-monorepo/` today. Before enabling uploads in a future phase:
  1. Use short-lived S3 pre-signed PUT URLs with strict `Content-Length` and `Content-Type` conditions.
  2. Enforce magic-byte / MIME allowlisting (images/PDF only; reject SVG/HTML) and strip EXIF metadata.
  3. Serve user uploads exclusively from an isolated sandboxed domain/CDN with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
  4. Integrate asynchronous malware scanning via `apps/worker` before marking uploads active.

## 7. Honest Residual Risks & Production Security Checklist
- **Not Verified Against Live Services:** PostgreSQL (`127.0.0.1:5432`) and Redis (`127.0.0.1:6379`) are not running locally; live DB `pg_trgm`/migration execution and distributed Redis rate-limiting/pub-sub remain unverified at runtime.
- **Deferred Dependency Advisories:** `next@15.1.6` and `vitest@2.1.8` advisories remain open until scheduled framework upgrades.
- **Infrastructure Controls (Phase 8 / `PROD-008`):** TLS termination, reverse-proxy WAF rules, secret rotation automation, CSP nonce tightening for Next.js production, and external penetration testing remain required before public internet launch.
