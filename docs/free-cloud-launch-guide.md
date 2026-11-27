# INNOVANTA 2.0 — Free-to-Start Cloud Deployment Guide (`PROD-010`)

This guide walks through deploying `innovanta-monorepo/` cleanly using free-tier cloud infrastructure with zero cross-domain Safari cookie issues and a clear path to scale.

## 1. Architecture Overview
- **Frontend (`apps/web`):** Vercel (Hobby free tier) using Next.js `API_INTERNAL_URL` rewrites (`/api/v1/:path*`) for same-origin `HttpOnly` + `SameSite=Lax` session cookies.
- **Backend API & Worker (`apps/api`, `apps/worker`):** Render (via `innovanta-monorepo/render.yaml`) or Railway.
- **PostgreSQL 16:** Neon or Supabase free tier (avoids Render's 30-day free PostgreSQL expiration).
- **Redis 7:** Upstash free tier (`rediss://` TLS URL).
- **Edge DNS / TLS / DDoS Protection:** Cloudflare Free plan in front of your custom domain.

## 2. Step-by-Step Deployment

### Step 1: Provision PostgreSQL 16 (Neon / Supabase) & Redis 7 (Upstash)
1. Create a free PostgreSQL 16 database on **Neon** or **Supabase** and copy the pooled/direct `DATABASE_URL` (`?sslmode=require`).
2. Create a free Redis database on **Upstash** and copy the `rediss://` `REDIS_URL`.

### Step 2: Deploy `@innovanta/api` (& `@innovanta/worker`) on Render or Railway
1. Push `innovanta-monorepo/` to a dedicated GitHub repository.
2. In Render, create a **Blueprint** pointing at `innovanta-monorepo/render.yaml` (or deploy `apps/api/Dockerfile` on Railway).
3. Configure environment variables (never commit real values):
   - `DATABASE_URL`: Neon/Supabase connection string
   - `REDIS_URL`: Upstash `rediss://...` connection string
   - `WEB_ORIGIN`: Your Vercel / custom frontend origin (e.g., `https://app.yourdomain.com`)
   - `SESSION_SECRET`, `JWT_SECRET`, `CSRF_SECRET`: Auto-generated 32+ char random secrets
4. Verify `GET https://<api-host>/api/v1/health/ready` returns `200` (`"status":"ready"`).
   *(Note: On Render's free web tier, instances sleep after 15 minutes of inactivity and take ~30–50s on cold start; `apps/web` displays a clean retry notice while waking.)*

### Step 3: Deploy `@innovanta/web` on Vercel (Same-Origin Proxy)
1. Import the GitHub repository in **Vercel** with Root Directory set to `innovanta-monorepo/apps/web` (or monorepo root with `@innovanta/web` filter).
2. Set Vercel Environment Variables:
   - `NEXT_PUBLIC_API_URL="/api/v1"`
   - `API_INTERNAL_URL="https://<your-render-or-railway-api-host>"`
   - `NEXT_PUBLIC_REALTIME_URL="https://<your-render-or-railway-api-host>"`
3. Deploy and verify `/`, `/auth`, and `/feed` work over same-origin `HttpOnly` cookies.

### Step 4: Put Cloudflare Free DNS/TLS/DDoS Proxy in Front
1. Add your custom domain to **Cloudflare** (Free plan) and enable the **Proxied** (orange cloud) CNAME records pointing to Vercel.
2. Set SSL/TLS mode to **Full (strict)** and enable **Bot Fight Mode** / basic rate-limiting rules for `/api/v1/auth/*`.

## 3. Scaling Triggers (Free Beta -> High-Concurrency Production)
- **Render API Cold Starts / CPU:** Upgrade `innovanta-api` from `free` to `starter` / `standard` once daily active users notice >1s cold starts or sustained >70% CPU.
- **Background Worker:** Enable `innovanta-worker` (`starter` plan) as soon as outbox email/maintenance volume grows beyond zero-cost beta.
- **Database & Redis:** Upgrade Neon/Supabase when connection counts exceed free pool limits or PITR retention >7 days is required; upgrade Upstash when daily commands exceed free tier quotas.
