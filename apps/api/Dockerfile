# syntax=docker/dockerfile:1.7
FROM node:22-alpine AS base
RUN apk add --no-cache openssl libc6-compat
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@11.24.0 --activate
WORKDIR /app

FROM base AS deps
RUN apk add --no-cache python3 make g++
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/package.json
COPY packages/api-contracts/package.json ./packages/api-contracts/package.json
COPY packages/config/package.json ./packages/config/package.json
COPY packages/types/package.json ./packages/types/package.json
COPY packages/validators/package.json ./packages/validators/package.json
RUN pnpm install --frozen-lockfile

FROM deps AS builder
COPY packages ./packages
COPY apps/api ./apps/api
RUN pnpm --filter @innovanta/api exec prisma generate && pnpm --filter @innovanta/api build

FROM node:22-alpine AS runner
RUN apk add --no-cache openssl libc6-compat
ENV NODE_ENV=production
ENV PORT=4000
WORKDIR /app
RUN addgroup -S innovanta && adduser -S innovanta -G innovanta
COPY --from=builder --chown=innovanta:innovanta /app/package.json ./package.json
COPY --from=builder --chown=innovanta:innovanta /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=builder --chown=innovanta:innovanta /app/node_modules ./node_modules
COPY --from=builder --chown=innovanta:innovanta /app/packages ./packages
COPY --from=builder --chown=innovanta:innovanta /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder --chown=innovanta:innovanta /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder --chown=innovanta:innovanta /app/apps/api/dist ./apps/api/dist
COPY --from=builder --chown=innovanta:innovanta /app/apps/api/prisma ./apps/api/prisma
USER innovanta
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/v1/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "./apps/api/node_modules/.bin/prisma migrate deploy --schema=apps/api/prisma/schema.prisma && node apps/api/dist/main.js"]
