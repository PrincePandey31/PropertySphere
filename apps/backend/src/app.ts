import { DomainError } from "./lifecycle-rules.js";
import swaggerUi from "swagger-ui-express";
import { readFileSync } from "node:fs";
const spec=JSON.parse(readFileSync(new URL("../../../docs/api/openapi.json",import.meta.url),"utf8"));
import { webhook } from "./integrations.js";
import { routes } from "./routes.js";
import { PrismaClient } from "@prisma/client";
import { ZodError } from "zod";
import express, { type ErrorRequestHandler } from "express";
import { randomUUID } from "node:crypto";

export type Dependencies = {
  database: () => Promise<unknown>;
  redis: () => Promise<unknown>;
};

async function probe(check: () => Promise<unknown>): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.resolve().then(check),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), 1500);
      }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function createApp(deps: Dependencies, db?: PrismaClient) {
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    const requestId = randomUUID();
    const start = Date.now();
    res.setHeader("X-Request-Id", requestId);
    res.setHeader("Cache-Control", "no-store");
    res.on("finish", () => {
      console.log(
        JSON.stringify({
          requestId,
          method: req.method,
          route: req.route?.path ?? "unmatched",
          status: res.statusCode,
          durationMs: Date.now() - start,
        }),
      );
    });
    next();
  });
  if (db) app.post("/api/v1/webhooks/sandbox", express.raw({type:"application/json",limit:"32kb"}), webhook(db));
  app.use("/api/v1/leases/:id/documents",express.json({limit:"3mb"}));
  app.use(express.json({ limit: "32kb" }));
  app.get("/openapi.json",(_req,res)=>res.json(spec));
  app.use("/docs",swaggerUi.serve,swaggerUi.setup(spec));
  app.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "propertysphere-api" });
  });
  app.get("/ready", async (_req, res) => {
    const [database, redis] = await Promise.all([
      probe(deps.database),
      probe(deps.redis),
    ]);
    const ready = database && redis;
    res.status(ready ? 200 : 503).json({
      status: ready ? "ready" : "not_ready",
      dependencies: { database, redis },
    });
  });
  app.get("/api/v1", (_req, res) => {
    res.json({ name: "PropertySphere", version: "0.5.0", phase: 5 });
  });
  if (db) app.use("/api/v1", routes(db));
  app.use((_req, res) => {
    res
      .status(404)
      .json({ error: { code: "NOT_FOUND", message: "Route not found" } });
  });
  const errors: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof DomainError) {
      res.status(err.status).json({ error: { code: err.code } });
      return;
    }
    if (
      err?.code === "P2034" ||
      (typeof err?.message === "string" &&
        err.message.includes("active_lease_no_overlap"))
    ) {
      res.status(409).json({ error: { code: "CONFLICT" } });
      return;
    }
    if (err instanceof ZodError) {
      res.status(400).json({ error: { code: "INVALID_INPUT" } });
      return;
    }
    if (["P2025", "P2002", "P2003", "P2018"].includes(err?.code)) {
      res.status(err.code === "P2002" ? 409 : 404).json({
        error: { code: err.code === "P2002" ? "CONFLICT" : "NOT_FOUND" },
      });
      return;
    }
    const invalid =
      err instanceof SyntaxError &&
      (err as SyntaxError & { status?: number }).status === 400;
    const oversized = err?.status === 413;
    res.status(invalid ? 400 : oversized ? 413 : 500).json({
      error: {
        code: invalid
          ? "INVALID_JSON"
          : oversized
            ? "PAYLOAD_TOO_LARGE"
            : "INTERNAL_ERROR",
        message: invalid
          ? "Invalid JSON"
          : oversized
            ? "Request body too large"
            : "Request failed",
      },
    });
  };
  app.use(errors);
  return app;
}
