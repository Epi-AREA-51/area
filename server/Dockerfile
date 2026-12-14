FROM docker.io/library/node:26.14.0-slim AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN npm install --global corepack@0.37.0 && corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY server/package.json server/
COPY packages packages
COPY plugins plugins
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter "server..."
COPY server server
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm --filter "server..." build && pnpm --filter server deploy --prod /out

FROM docker.io/library/node:26.14.0-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/package.json ./
COPY --from=build /out/node_modules node_modules
COPY --from=build /out/dist dist
COPY --from=build /repo/server/drizzle drizzle
USER node
EXPOSE 8080
CMD ["node", "dist/main.js"]
