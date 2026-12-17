# ── Builder ──────────────────────────────────────────────────────
FROM node:22-alpine AS builder
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

# Dependencies first (cache layer)
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY .npmrc ./
RUN pnpm install --frozen-lockfile

# Source and build (only what's needed for server)
COPY packages/entity-resolver/ ./packages/entity-resolver/
RUN pnpm --filter @agentix-e/entity-resolver build

# ── Production dependencies ──────────────────────────────────────
FROM builder AS deps
RUN pnpm --prod --filter @agentix-e/entity-resolver deploy /prod

# ── Runtime ──────────────────────────────────────────────────────
FROM node:22-alpine AS runner
RUN addgroup -S eruser && adduser -S eruser -G eruser
WORKDIR /app

# Copy production artifacts
COPY --from=deps /prod/node_modules ./node_modules
COPY --from=deps /prod/package.json ./package.json
COPY --from=builder /app/packages/entity-resolver/dist ./dist

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD node -e "const http=require('http');http.get('http://localhost:3000/health',r=>{process.exit(r.statusCode===200?0:1)})"

USER eruser
CMD ["node", "dist/server/index.js"]
