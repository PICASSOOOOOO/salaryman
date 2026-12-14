FROM node:24-bookworm-slim AS build

WORKDIR /workspace

RUN corepack enable && corepack prepare pnpm@10.26.1 --activate

COPY . .

RUN pnpm install --frozen-lockfile --prod=false

ARG RENDER_GIT_COMMIT
ARG SOURCE_COMMIT
ARG SALARYMAN_CHANNEL
ARG SALARYMAN_VERSION
ARG VITE_GAME_RELEASE_CHANNEL
ENV RENDER_GIT_COMMIT=$RENDER_GIT_COMMIT \
    SOURCE_COMMIT=$SOURCE_COMMIT \
    SALARYMAN_CHANNEL=$SALARYMAN_CHANNEL \
    SALARYMAN_VERSION=$SALARYMAN_VERSION \
    VITE_GAME_RELEASE_CHANNEL=$VITE_GAME_RELEASE_CHANNEL

RUN pnpm --filter @workspace/interview-helper run build
RUN pnpm --filter @workspace/api-server run build
RUN pnpm --filter @workspace/db deploy --legacy /workspace/db-runtime

FROM node:24-bookworm-slim AS runtime

WORKDIR /workspace

ENV NODE_ENV=production \
    PORT=8080 \
    NODE_PATH=/workspace/artifacts/api-server/dist/runtime/node_modules

COPY --from=build /workspace/artifacts/api-server/dist /workspace/artifacts/api-server/dist
COPY --from=build /workspace/artifacts/interview-helper/dist/public /workspace/artifacts/interview-helper/dist/public
COPY --from=build /workspace/db-runtime /workspace/db-runtime

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e 'fetch(`http://127.0.0.1:${process.env.PORT || 8080}/api/healthz`).then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))'

CMD ["sh", "-c", "cd /workspace/db-runtime && ./node_modules/.bin/drizzle-kit push --force --config ./drizzle.config.ts && cd /workspace && exec node artifacts/api-server/dist/index.cjs"]
