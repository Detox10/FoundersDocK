<div align="center">

<a href="https://innovanta-2-0.vercel.app">
  <img src="./docs/assets/hero-pixel-world.svg" alt="FoundersDocK — Build. Validate. Prove." width="100%" />
</a>

<br />

<p>
  <a href="https://innovanta-2-0.vercel.app">
    <img src="https://img.shields.io/badge/LAUNCH%20LIVE%20APP-FoundersDocK-111318?style=for-the-badge&logo=vercel&logoColor=white" alt="Launch Live App" />
  </a>
  <a href="https://innovanta-api.onrender.com/api/v1/health/ready">
    <img src="https://img.shields.io/badge/API%20HEALTH-READY%20CHECK-10B981?style=for-the-badge&logo=render&logoColor=white" alt="Live API Ready Check" />
  </a>
  <a href="https://github.com/Detox10/innovanta-2.0/actions/workflows/ci.yml">
    <img src="https://github.com/Detox10/innovanta-2.0/actions/workflows/ci.yml/badge.svg" alt="FoundersDocK CI/CD" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js-15.5.29-0F172A?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 15.5.29" />
  <img src="https://img.shields.io/badge/NestJS-10.4-E0234E?style=flat-square&logo=nestjs&logoColor=white" alt="NestJS" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-336791?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/Redis-7-DC382D?style=flat-square&logo=redis&logoColor=white" alt="Redis 7" />
  <img src="https://img.shields.io/badge/Prisma-5.22.0-2D3748?style=flat-square&logo=prisma&logoColor=white" alt="Prisma 5.22.0" />
  <img src="https://img.shields.io/badge/Release-v0.2.0-84CC16?style=flat-square" alt="Release v0.2.0" />
  <img src="https://img.shields.io/badge/Audit-CI%20Gated-10B981?style=flat-square&logo=securityscorecard&logoColor=white" alt="CI Gated Security Audit" />
  <img src="https://img.shields.io/badge/Node.js-22.x-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node 22" />
</p>

</div>

---

## Why FoundersDocK Exists

Brilliant student and founder ideas rarely fail from lack of ambition—they die scattered across forgotten notes apps, buried chat threads, spreadsheets, and unvalidated prototypes.

**FoundersDocK** is a single full-stack builder operating system built around the **BUILD · VALIDATE · PROVE** loop (`IDEA → CONNECT → BUILD → LAUNCH → GROW`). Teams pitch concepts, assemble collaborators, ship in structured workspaces, stress-test products with real outside testers in **Validation Lab**, and earn tamper-resistant **Proof-of-Impact** reputation inside an interactive **Modern Bento SaaS** workspace—backed strictly by live PostgreSQL + Redis APIs with zero synthetic data.

<div align="center">
  <img src="./docs/assets/pixel-divider.svg" alt="Pixel motion divider" width="100%" />
</div>

## The 5-Stage Builder Quest

<div align="center">
  <img src="./docs/assets/quest-map-motion.svg" alt="FoundersDocK 5-Stage Builder Quest" width="100%" />
</div>

<br />

<details open>
<summary><strong>Stage 01 — IDEA · Pitch, Validate &amp; Discover Early Signals</strong></summary>

- **Mission:** Capture structured problem/solution pitches, filter published concepts by journey stage, discuss architecture in nested comments, and surface emerging builders across public directories.
- **Live Routes:** `/feed`, `/discover`, `/opportunities`
- **Under the Hood:** PostgreSQL GIN full-text search + `pg_trgm` trigram similarity indexing via `SearchModule`, Redis cache-aside with `±15%` TTL jitter and stampede coalescing, and `nextCursor` infinite loading via `LoadMoreBar`.

</details>

<details>
<summary><strong>Stage 02 — CONNECT · Assemble Co-Founders, Mentors &amp; Contributors</strong></summary>

- **Mission:** Form two-way verified collaborator connections, filter incoming/outgoing/accepted requests, and match with mentors for scoped advisory sessions.
- **Live Routes:** `/network`, `/mentors`, `/discover`
- **Under the Hood:** Serializable / unique-constrained connection workflow engine handling concurrent dual-send race conditions (`A -> B` and `B -> A`) atomically inside Prisma transactions with transactional notifications.

</details>

<details>
<summary><strong>Stage 03 — BUILD · Coordinate Teams in Private Rooms &amp; Realtime Chat</strong></summary>

- **Mission:** Spin up public or private project workspaces, assign tasks across status columns, track milestones, run structured **Validation Lab** test sprints (`+10 Rep` verified findings / `+5 Rep` independent retests), and coordinate in live multi-member conversations.
- **Live Routes:** `/workspace`, `/validate`, `/messages`
- **Under the Hood:** Authorized `ValidationModule` anti-abuse enforcement (self-test & duplicate guards, atomic `ReputationEvent` ledger, public leaderboard endpoint) paired with Socket.IO `/realtime` gateway (`@socket.io/redis-adapter`, single-use handshake tickets, `ConversationMember` authorization) and optimistic message delivery.

</details>

<details>
<summary><strong>Stage 04 — LAUNCH · Publish Verified Outcomes, Roles &amp; Organizations</strong></summary>

- **Mission:** Ship build showcases with measurable impact notes, invite peer review feedback, publish hiring/grant opportunities, and organize partner labs or teams.
- **Live Routes:** `/showcase`, `/opportunities`, `/organizations`, `/notifications`
- **Under the Hood:** Persistence-first `OutboxEvent` table processed by BullMQ background workers (`outbox-relay`, `maintenance`, `email-delivery`) with exponential backoff retries and `DEAD_LETTER` escalation.

</details>

<details>
<summary><strong>Stage 05 — GROW · Manage Identity, Reputation &amp; Community Safety</strong></summary>

- **Mission:** Curate public/connections/private developer profiles (`/profile`, `/u/[username]`) with Earned Proof-of-Work Milestone Badges and traceable Proof-of-Impact graphs, inspect active multi-device sessions, rotate credentials safely, and enforce community safety.
- **Live Routes:** `/profile`, `/notifications`, `/moderation`, `/auth`
- **Under the Hood:** Async Argon2id password hashing, rotated `HttpOnly` + `SameSite=Lax` sessions, double-submit CSRF + `WEB_ORIGIN` enforcement, strict centralized RBAC policies, and safe HTTP/HTTPS URL allowlisting.

</details>

<div align="center">
  <img src="./docs/assets/pixel-divider.svg" alt="Pixel motion divider" width="100%" />
</div>

## Live Cloud Circuit & Production Engineering

<div align="center">
  <img src="./docs/assets/architecture-circuit.svg" alt="FoundersDocK Live Cloud Circuit Architecture" width="100%" />
</div>

<br />

| Engineering Layer | Production Implementation & Verified Evidence |
| :--- | :--- |
| **Authentication & Privacy** | Async **Argon2id** hashing, `HttpOnly` + `SameSite=Lax` cookies proxied same-origin at `/api/v1` via Next.js `API_INTERNAL_URL`, single-use Socket.IO handshake tickets (`POST /api/v1/auth/realtime-token`), CSRF double-submit guard, strict `WEB_ORIGIN` verification, Helmet security headers, and `AdminRoleGuard` + fail-closed `SessionAuthGuard`. |
| **Scale & Performance** | **Redis 7** cache-aside + distributed `RedisThrottlerStorage` rate limiting with graceful in-memory fallback, **PostgreSQL 16** GIN FTS / `pg_trgm` indexes, batched conversation unread queries (`N+1` eliminated), cursor pagination, and `30` Prisma relational models across `6` additive migrations. |
| **Zero-Downtime Operations** | Independent **Vercel** frontend (`apps/web/vercel.json`) paired with **Render** Docker API (`render.yaml` `buildFilter` backend path isolation), Node 22 Alpine Docker images with OpenSSL 3.x + `linux-musl-openssl-3.0.x` Prisma engine, `trust proxy` support, and idempotent startup `prisma migrate deploy`. |
| **Quality & CI/CD Gates** | **GitHub Actions** (`Node 22` + PostgreSQL 16 service) executing `@innovanta/ui` (`4/4` tests), `@innovanta/api` (`25` files / `69` tests incl. 14 OWASP security cases & Validation Lab anti-abuse), `@innovanta/worker` (`4/4` tests), Turborepo `typecheck` (`7/7`), production builds (`19` Next.js routes), and blocking `--audit-level=critical` (`0` criticals). |

<div align="center">
  <img src="./docs/assets/pixel-divider.svg" alt="Pixel motion divider" width="100%" />
</div>

## Quick-Start & Deployment Vault

<details>
<summary><strong>Run Locally in 60 Seconds (Ports 3000 &amp; 4000)</strong></summary>

```bash
# 1. Install workspace dependencies (Node >= 22.13 + pnpm 11.24.0)
pnpm install --frozen-lockfile

# 2. Boot PostgreSQL 16 & Redis 7 containers
docker compose up -d --wait

# 3. Apply Prisma 5.22.0 schema & migrations (configure .env from .env.example first)
pnpm --filter @innovanta/api exec prisma migrate deploy

# 4. Launch Web (:3000), API (:4000), and Worker runtimes
pnpm dev
```

</details>

<details>
<summary><strong>Deploy Your Own $0 Cloud Stack (Neon + Upstash + Render + Vercel + Cloudflare)</strong></summary>

Follow the step-by-step playbook in [docs/free-cloud-launch-guide.md](./docs/free-cloud-launch-guide.md):

1. **PostgreSQL 16 & Redis 7:** Provision free **Neon** (or Supabase) PostgreSQL (`?sslmode=require`) and **Upstash** TLS Redis (`rediss://...`).
2. **Backend API on Render:** Create a Blueprint from [`render.yaml`](./render.yaml) (deploys `apps/api/Dockerfile` on `plan: free`, skips unrelated frontend commits via `buildFilter`, runs `prisma migrate deploy` automatically before boot, and monitors `/api/v1/health/live`).
3. **Frontend on Vercel:** Import the repository with Root Directory `apps/web` ([`apps/web/vercel.json`](./apps/web/vercel.json)), setting `NEXT_PUBLIC_API_URL="/api/v1"`, `API_INTERNAL_URL`, and `NEXT_PUBLIC_REALTIME_URL` so session cookies remain same-origin.
4. **Edge Protection:** Place **Cloudflare Free** DNS/TLS (`Full strict`) and rate-limit rules for `/api/v1/auth/*` in front of your custom domain.

</details>

<details>
<summary><strong>Monorepo Blueprint (innovanta-monorepo/)</strong></summary>

```text
.
├── .github/workflows/ci.yml       # GitHub Actions (Node 22, PG 16, Vitest, Build, Security Gate, Render Hook)
├── apps/
│   ├── api/                       # NestJS 10 modular-monolith REST + Socket.IO API + Prisma 5.22.0 schema
│   ├── web/                       # Next.js 15.5.29 App Router frontend, floating glass dock & vercel.json
│   └── worker/                    # BullMQ background worker runtime (outbox-relay, maintenance, email)
├── packages/
│   ├── api-contracts/             # Typed API envelopes & Socket.IO Client/Server event contracts
│   ├── config/                    # Shared strict TypeScript base configuration
│   ├── types/                     # Shared domain enums & JourneyStage types
│   ├── ui/                        # Apple-inspired glassmorphic primitives, 1:1 skeletons, LoadMoreBar & AuthPromptCard
│   └── validators/                # Shared Zod schemas & env parsers
├── e2e/                           # Playwright full-stack E2E & responsive/reduced-motion verification
├── docs/                          # Architecture, threat model, security, DR, readiness & launch runbooks
├── render.yaml                    # $0 Free-Tier Render Blueprint with backend buildFilter isolation
└── turbo.json                     # Turborepo task pipeline
```

</details>

<br />

<div align="center">

<a href="https://innovanta-2-0.vercel.app">
  <img src="./docs/assets/footer-pixel-wave.svg" alt="Ready to Manifest Your Next Big Thing? Join live at innovanta-2-0.vercel.app" width="100%" />
</a>

</div>
