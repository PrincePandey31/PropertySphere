import "./env.js";
import { PrismaClient } from "@prisma/client";
import { createClient } from "redis";
import { createApp } from "./app.js";

if (!process.env.DATABASE_URL || !process.env.REDIS_URL) {
  throw new Error("Missing DATABASE_URL or REDIS_URL. Run setup-phase1.ps1.");
}
const port = Number(process.env.API_PORT ?? "5286");
const host = process.env.API_HOST ?? "127.0.0.1";
const prisma = new PrismaClient();
const cache = createClient({ url: process.env.REDIS_URL, disableOfflineQueue: true, socket: { connectTimeout: 1500 } });
cache.on("error", () => console.error(JSON.stringify({ service: "redis", event: "connection_error" })));
void cache.connect().catch(() => console.error(JSON.stringify({ service: "redis", event: "connect_failed" })));
const app = createApp({
  database: () => prisma.$queryRaw`SELECT 1`,
  redis: () => cache.isReady ? cache.ping() : Promise.reject(new Error("Redis unavailable")),
},prisma);
const server = app.listen(port, host, () => console.log(JSON.stringify({ event: "listening", host, port })));
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  const force = setTimeout(() => process.exit(1), 5000);
  force.unref();
  server.close(async () => {
    try {
      if (cache.isOpen) cache.destroy();
      await prisma.$disconnect();
      process.exit(0);
    } catch {
      process.exit(1);
    }
  });
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
