# syntax=docker/dockerfile:1.7
FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@11.24.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json ./apps/web/package.json
COPY packages/api-contracts/package.json ./packages/api-contracts/package.json
COPY packages/config/package.json ./packages/config/package.json
COPY packages/types/package.json ./packages/types/package.json
COPY packages/ui/package.json ./packages/ui/package.json
COPY packages/validators/package.json ./packages/validators/package.json
RUN pnpm install --frozen-lockfile

FROM deps AS builder
ARG NEXT_PUBLIC_API_URL=/api/v1
ARG NEXT_PUBLIC_REALTIME_URL=http://localhost:4000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_REALTIME_URL=$NEXT_PUBLIC_REALTIME_URL
COPY packages ./packages
COPY apps/web ./apps/web
RUN pnpm --filter @innovanta/web build

FROM base AS runner
ENV NODE_ENV=production
ENV PORT=3000
WORKDIR /app
RUN addgroup -S innovanta && adduser -S innovanta -G innovanta
COPY --from=builder --chown=innovanta:innovanta /app/package.json ./package.json
COPY --from=builder --chown=innovanta:innovanta /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=builder --chown=innovanta:innovanta /app/node_modules ./node_modules
COPY --from=builder --chown=innovanta:innovanta /app/packages ./packages
COPY --from=builder --chown=innovanta:innovanta /app/apps/web/package.json ./apps/web/package.json
COPY --from=builder --chown=innovanta:innovanta /app/apps/web/node_modules ./apps/web/node_modules
COPY --from=builder --chown=innovanta:innovanta /app/apps/web/.next ./apps/web/.next
USER innovanta
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["pnpm", "--filter", "@innovanta/web", "exec", "next", "start", "-p", "3000"]
