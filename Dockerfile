FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY deploy/package.json deploy/package-lock.json ./
RUN npm ci --no-audit --no-fund --maxsockets=2
COPY app ./app
COPY deploy ./deploy
RUN node deploy/build.mjs

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/standalone ./standalone
COPY deploy/server.mjs deploy/database.mjs deploy/setup.mjs deploy/origin.mjs ./deploy/
COPY drizzle ./drizzle
RUN mkdir /data && chown node:node /data
USER node
ENV NODE_ENV=production DATA_DIR=/data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","deploy/server.mjs"]
