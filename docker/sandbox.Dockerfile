FROM node:22-bookworm-slim
WORKDIR /app
COPY services/integration-sandbox/server.mjs .
RUN mkdir -p /private/receipts && chown -R node:node /private
USER node
CMD ["node","server.mjs"]
