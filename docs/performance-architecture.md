# INNOVANTA 2.0 — Performance, Caching & Search Architecture (`PROD-005`)

## 1. Controlled Redis Cache-Aside (`CacheModule`)
- **Client:** Pinned `ioredis@5.4.2` with `lazyConnect: true`, `maxRetriesPerRequest: 1`, `enableOfflineQueue: false`, and graceful degradation when `REDIS_URL` is unset or Redis is unreachable.
- **Key Format:** `innovanta:v1:<domain>:<key>`
- **Security Invariant:** Only strictly public, non-sensitive reads are cached (`PUBLIC` profiles, `PUBLISHED` ideas, public organizations, and unauthenticated public search). Authorization decisions, `PRIVATE`/`CONNECTIONS` profiles, `DRAFT` ideas, and private projects are **never** cached.
- **Stampede & Payload Guards:**
  - In-process `inFlight` promise coalescing per cache key.
  - ±15% TTL jitter (`computeJitteredTtl`) to prevent synchronized expiry.
  - 128 KB (`MAX_CACHE_PAYLOAD_BYTES`) payload size cap.
- **Invalidation Rules:**
  - `updateMyProfile` -> deletes `profile:<userId>`, `profile:<oldUsername>`, `profile:<newUsername>`, and scans/deletes `profile-list:*`.
  - `createIdea` / `updateIdea` / `addComment` -> deletes `idea:<ideaId>` and scans/deletes `ideas-feed:*`.
  - `createOrganization` -> scans/deletes `orgs-list:*`.

## 2. Distributed Rate Limiting & Latency Metrics
- `RedisThrottlerStorage` backs `@nestjs/throttler` with Redis (`INCR` + `PEXPIRE`) when `REDIS_URL` is configured, falling back to an in-memory `Map` otherwise.
- `LatencyMetricsMiddleware` + `LatencyMetricsService` attach `X-Response-Time` and expose `GET /api/v1/health/metrics` (`p50Ms`, `p95Ms`, `p99Ms`, `count`, and cache `hits`/`misses`/`bypass`/`errors`/`hitRatio`).

## 3. Query Optimization & Cursor Pagination
- **N+1 Elimination:** `MessagingService.listConversations` replaces per-conversation unread scanning (`messages: { take: 20 }`) with `take: 1` preview plus a single batched `prisma.message.findMany({ where: { conversationId: { in: convIds }, senderId: { not: userId } }, select: { conversationId: true, createdAt: true } })`.
- **Cursor Pagination:** `paginationQuerySchema` and `discoveryQuerySchema` accept optional `cursor` (UUID) alongside `limit` and backward-compatible `page`, returning `nextCursor` on `ideas`, `users`, `organizations`, `messages`, `notifications`, and `search`.

## 4. PostgreSQL FTS & `pg_trgm` Search (`SearchModule`)
- Migration `20261127030000_prod_005_fts_trgm_search` enables `pg_trgm` and creates GIN `to_tsvector` and `gin_trgm_ops` indexes on `Profile`, `Idea`, `Project`, `Opportunity`, and `Organization`.
- `GET /api/v1/search?q=...&type=all|users|ideas|projects|opportunities|organizations&cursor=...&limit=...` enforces Zod input bounds (`q` 1..100 chars), visibility filtering, relevance ranking, and cursor pagination.

## 5. Remaining Bottlenecks
- Live PostgreSQL (`127.0.0.1:5432`) and Redis (`127.0.0.1:6379`) must be started to run `prisma migrate deploy` and `EXPLAIN ANALYZE` against production GIN index plans.
