# GoodNeighbour API. Build:  docker build -t househunter-api .
# Run:    docker run --env-file .env -p 4000:4000 -v hh-uploads:/app/uploads househunter-api
#
# uploads/ is a volume so files survive redeploys while STORAGE_DRIVER=local.
# With STORAGE_DRIVER=s3 new uploads go to the bucket and the volume only holds
# files from before the switch.

FROM node:20-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:20-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
RUN mkdir -p uploads backups && chown -R node:node /app
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.js"]
