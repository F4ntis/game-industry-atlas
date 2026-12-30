# syntax=docker/dockerfile:1

FROM node:22.18-alpine AS dependencies
WORKDIR /workspace

COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/package.json
COPY apps/desktop/package.json ./apps/desktop/package.json
COPY apps/worker/package.json ./apps/worker/package.json
COPY packages/database/package.json ./packages/database/package.json

RUN npm ci --no-audit --no-fund

FROM node:22.18-alpine AS builder
WORKDIR /workspace
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=dependencies /workspace/node_modules ./node_modules
COPY . .

RUN npm run updater:bundle
RUN npm run build --workspace @gia/web

FROM node:22.18-alpine AS runner
WORKDIR /workspace
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 nextjs
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

COPY --chown=nextjs:nodejs --from=builder /workspace/apps/web/.next/standalone ./
COPY --chown=nextjs:nodejs --from=builder /workspace/apps/web/.next/static ./apps/web/.next/static
COPY --chown=nextjs:nodejs --from=builder /workspace/apps/web/public ./apps/web/public
COPY --chown=nextjs:nodejs --from=builder /workspace/node_modules ./node_modules
COPY --chown=nextjs:nodejs --from=builder /workspace/packages/database ./packages/database

USER nextjs

EXPOSE 3000

CMD ["sh", "-c", "node packages/database/scripts/migrate.mjs && node apps/web/server.js"]
