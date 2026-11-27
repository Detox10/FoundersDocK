# syntax=docker/dockerfile:1.7
FROM node:22-alpine AS base
RUN apk add --no-cache openssl libc6-compat
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@11.24.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/worker/package.json ./apps/worker/package.json
COPY packages/config/package.json ./packages/config/package.json
COPY packages/types/package.json ./packages/types/package.json
COPY packages/validators/package.json ./packages/validators/package.json
RUN pnpm install --frozen-lockfile

FROM deps AS builder
COPY packages ./packages
COPY apps/worker ./apps/worker
RUN pnpm --filter @innovanta/worker build

FROM node:22-alpine AS runner
RUN apk add --no-cache openssl libc6-compat
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup -S innovanta && adduser -S innovanta -G innovanta
COPY --from=builder --chown=innovanta:innovanta /app/package.json ./package.json
COPY --from=builder --chown=innovanta:innovanta /app/node_modules ./node_modules
COPY --from=builder --chown=innovanta:innovanta /app/packages ./packages
COPY --from=builder --chown=innovanta:innovanta /app/apps/worker/package.json ./apps/worker/package.json
COPY --from=builder --chown=innovanta:innovanta /app/apps/worker/node_modules ./apps/worker/node_modules
COPY --from=builder --chown=innovanta:innovanta /app/apps/worker/dist ./apps/worker/dist
USER innovanta
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD pgrep -f "apps/worker/dist/main.js" >/dev/null || exit 1
CMD ["node", "apps/worker/dist/main.js"]
