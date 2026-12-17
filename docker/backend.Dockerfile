FROM node:22-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
COPY apps/backend/package.json apps/backend/package.json
COPY apps/frontend/package.json apps/frontend/package.json
RUN npm ci --no-audit --no-fund
COPY apps/backend apps/backend
COPY docs docs
RUN npm run db:generate && npm run build -w @propertysphere/backend
RUN mkdir -p /private/documents && chown -R node:node /private
ENV NODE_ENV=production
USER node
CMD ["npm","run","start","-w","@propertysphere/backend"]
