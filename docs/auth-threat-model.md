# INNOVANTA 2.0 — Authentication & Authorization Threat Model

## 1. Password Storage & Event-Loop Protection
- **Threat:** Offline brute-force/GPU cracking of leaked hashes; CPU DoS on main Node.js event loop during concurrent logins.
- **Mitigation:** Asynchronous **Argon2id** (`argon2@0.41.1`, `memoryCost: 65536` KiB, `timeCost: 3`, `parallelism: 1`) executing on libuv worker threads. Zero synchronous `scryptSync` calls remain.

## 2. Session Lifecycle & Cookie Hardening
- **Threat:** Session hijacking, indefinite stale sessions, fixation, or cookie-jar overwriting.
- **Mitigation:**
  - Cryptographically random 32-byte opaque session tokens stored as SHA-256 hashes in PostgreSQL `Session`.
  - Enforced **7-day absolute TTL** (`SESSION_TTL_MS`) and **24-hour idle timeout** (`SESSION_IDLE_TTL_MS` via `Session.lastSeenAt`).
  - Session rotation on `login` and `changePassword`; full revocation of all active sessions on `changePassword` and `confirmPasswordReset`; multi-device session listing (`GET /api/v1/auth/sessions`) and targeted revocation (`DELETE /api/v1/auth/sessions/:id`).
  - Cookies use `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production, and `__Host-innovanta_session` prefix when `Secure` is enabled.

## 3. Cross-Site Request Forgery (CSRF)
- **Threat:** Cross-origin forged `POST`/`PATCH`/`PUT`/`DELETE` requests leveraging automatic browser cookies.
- **Mitigation:** Global `CsrfGuard` validates `Origin` against `WEB_ORIGIN` and enforces constant-time double-submit matching between the `innovanta_csrf` cookie (`GET /api/v1/auth/csrf`) and `X-CSRF-Token` request header on all cookie-authenticated state-changing requests.

## 4. Credential Stuffing, Enumeration & HTTP Hardening
- **Threat:** Brute-force login/reset attempts, account enumeration, clickjacking/MIME sniffing.
- **Mitigation:**
  - `@nestjs/throttler` rate limiting globally (`120/min`) and tightened on `/auth/login` (`10/min`), `/auth/register` (`10/min`), and `/auth/password-reset/*` (`5/min`).
  - Non-enumerating generic responses on `/auth/password-reset/request` with SHA-256 hashed 15-minute single-use `PasswordResetToken` records.
  - `helmet()` security headers (`X-Content-Type-Options`, `X-Frame-Options`, HSTS in prod).

## 5. Centralized Authorization & IDOR Prevention
- **Threat:** Privilege escalation (`MEMBER` → `MODERATOR`/`ADMIN`) or cross-user IDOR.
- **Mitigation:** Registration hardcodes `UserRole.MEMBER`. `AuthorizationPolicy` centralizes role (`MEMBER`, `MENTOR`, `INVESTOR`, `MODERATOR`, `ADMIN`) and resource-ownership/participant assertions across domain services.
