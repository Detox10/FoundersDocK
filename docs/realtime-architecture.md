# INNOVANTA 2.0 — Realtime, Transactional Outbox & BullMQ Worker Architecture (`PROD-006`)

## 1. Authenticated Socket.IO Gateway (`innovanta-monorepo/apps/api/src/realtime/realtime.gateway.ts`)
- **Namespace:** `/realtime` (`withCredentials: true`).
- **Handshake Authentication:** `handleConnection` extracts the `HttpOnly` session cookie (`innovanta_session` / `__Host-innovanta_session`) from `client.handshake.headers.cookie` and validates it via `AuthService.authenticateToken(token)`. Unauthenticated, forged, or expired sockets are disconnected immediately. Client-supplied user IDs or unsigned tokens are never accepted.
- **Room Isolation & Authorization:**
  - Every authenticated socket is automatically joined ONLY to `user:<authenticatedUserId>`.
  - `conversation:join` validates `conversationId` as a UUID and checks `ConversationMember` membership in PostgreSQL before calling `client.join('conversation:<id>')`. Non-members receive `{ ok: false, error: 'FORBIDDEN' }`.
- **Horizontal Scaling:** Uses `@socket.io/redis-adapter@8.3.0` when `REDIS_URL` is configured, with automatic single-instance fallback when `REDIS_URL` is unset or unreachable.

## 2. Typed Realtime Event Contracts (`innovanta-monorepo/packages/api-contracts/src/index.ts`)
- `notification:new`: `{ id, userId, type, title, body, createdAt }` emitted to `user:<userId>`.
- `message:new`: `{ id, conversationId, senderId, body, createdAt }` emitted to `conversation:<conversationId>`.
- `message:read`: `{ conversationId, userId, readAt, unreadCount? }` emitted to `conversation:<conversationId>`.

## 3. Persistence-First Transactional Outbox (`OutboxEvent`)
- Migration `20261127040000_prod_006_outbox_realtime` adds `OutboxStatus` (`PENDING`, `PROCESSING`, `PROCESSED`, `DEAD_LETTER`) and `OutboxEvent` with unique `idempotencyKey` and composite index `(status, nextRetryAt, createdAt)`.
- `NotificationsService.createNotification` and `MessagingService.sendMessage` / `markConversationRead` commit business records to PostgreSQL **first**, enqueue `OutboxEvent` (`idempotencyKey` prevents duplicates), and only then emit Socket.IO events. Redis or WebSocket failures never roll back or lose persisted data.

## 4. Independent BullMQ Workers (`apps/worker/`)
- **Queues:** `outbox-relay`, `maintenance`, and `email-delivery`.
- **Retry & Dead-Letter Policy:** `processOutboxJob` skips `PROCESSED`/`DEAD_LETTER` events idempotently, tracks `attempts`, schedules exponential backoff (`nextRetryAt`), and escalates to `DEAD_LETTER` once `attempts >= maxAttempts`.
- **Maintenance & Email:** `processMaintenanceJob` cleans up expired `Session` and `PasswordResetToken` rows; `processEmailJob` delegates to `EmailTransport` (`StubEmailTransport` logs only redacted recipient domain and template name).
- **Graceful Shutdown:** `WorkerRuntime.stop()` drains active BullMQ workers and closes Redis connections cleanly on `SIGINT`/`SIGTERM`.
