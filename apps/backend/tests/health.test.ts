import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";

const ok = async () => true;
const fail = async () => { throw new Error("SECRET_DB_DETAILS"); };

describe("Phase 1 service contract", () => {
  it("returns liveness even during outages", async () => {
    const response = await request(createApp({ database: fail, redis: fail })).get("/health");
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
    expect(response.headers["x-request-id"]).toBeTruthy();
  });
  it("returns readiness only when both dependencies work", async () => {
    const response = await request(createApp({ database: ok, redis: ok })).get("/ready");
    expect(response.status).toBe(200);
    expect(response.body.dependencies).toEqual({ database: true, redis: true });
  });
  it("fails safely when database is down", async () => {
    const response = await request(createApp({ database: fail, redis: ok })).get("/ready");
    expect(response.status).toBe(503);
    expect(response.body.dependencies).toEqual({ database: false, redis: true });
    expect(JSON.stringify(response.body)).not.toContain("SECRET");
  });
  it("fails safely when redis is down", async () => {
    const response = await request(createApp({ database: ok, redis: fail })).get("/ready");
    expect(response.status).toBe(503);
    expect(response.body.dependencies.redis).toBe(false);
  });
  it("bounds slow dependencies", async () => {
    const response = await request(createApp({ database: () => new Promise(() => {}), redis: ok })).get("/ready");
    expect(response.status).toBe(503);
  });
  it("exposes the versioned API root", async () => {
    expect((await request(createApp({ database: ok, redis: ok })).get("/api/v1")).body.phase).toBe(4);
  });
  it("returns a safe not-found error", async () => {
    expect((await request(createApp({ database: ok, redis: ok })).get("/missing")).body.error.code).toBe("NOT_FOUND");
  });
  it("rejects malformed JSON", async () => {
    const response = await request(createApp({ database: ok, redis: ok })).post("/missing").set("Content-Type", "application/json").send("{bad");
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_JSON");
  });
});
