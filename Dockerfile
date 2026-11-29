# syntax=docker/dockerfile:1
FROM --platform=$BUILDPLATFORM node:24-alpine AS web
WORKDIR /web
COPY vendor/roku/web/package.json vendor/roku/web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY vendor/roku/web/ ./
RUN npm run build && mkdir -p /empty-data

FROM node:24-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DATA_DIR=/app/data STATIC_DIR=/app/web ROKU_URL=http://roku:8000
WORKDIR /app
COPY --chown=node:node package.json server.mjs ./
COPY --chown=node:node public ./public
COPY --from=web --chown=node:node /web/dist ./web
COPY --from=web --chown=node:node /empty-data /app/data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.mjs"]
