FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY apps/backend/package.json apps/backend/package.json
COPY apps/frontend/package.json apps/frontend/package.json
RUN npm ci --no-audit --no-fund
COPY apps/frontend apps/frontend
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w @propertysphere/frontend
RUN chown -R node:node /app/apps/frontend/.next
ENV NODE_ENV=production
USER node
WORKDIR /app/apps/frontend
CMD ["../../node_modules/.bin/next","start","--hostname","0.0.0.0","--port","3086"]
