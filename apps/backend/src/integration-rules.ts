import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { ensure } from "./lifecycle-rules.js";
import type { Lease, Deposit } from "@prisma/client";
export const sha = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
export const terms = (l: Lease & { deposit: Deposit | null }) =>
  sha(JSON.stringify([l.id,l.unitId,l.tenantId,l.startsOn.toISOString(),l.endsOn.toISOString(),l.monthlyRent.toFixed(2),l.currency,l.deposit?.amount.toFixed(2) ?? null]));
const base = z.object({eventId:z.string().uuid(),intentId:z.string().uuid(),outcome:z.enum(["SUCCEEDED","FAILED"])});
export const eventSchema = z.discriminatedUnion("kind",[
  base.extend({kind:z.literal("PAYMENT"),amount:z.string().regex(/^\d{1,10}\.\d{2}$/),currency:z.string().regex(/^[A-Z]{3}$/)}).strict(),
  base.extend({kind:z.literal("SIGNATURE"),termsDigest:z.string().regex(/^[a-f0-9]{64}$/)}).strict()
]);
export type GatewayEvent = z.infer<typeof eventSchema>;
export function enabled() {
  return process.env.SANDBOX_ENABLED === "true" && (process.env.SANDBOX_WEBHOOK_SECRET?.length ?? 0)>=32 && (process.env.SANDBOX_INTERNAL_SECRET?.length ?? 0)>=32;
}
export function authenticate(raw: Buffer, timestamp: string, signature: string, now = Date.now()) {
  ensure(enabled(),"SANDBOX_DISABLED",503);
  ensure(/^\d{13}$/.test(timestamp) && Math.abs(now-Number(timestamp))<=300000 && /^[a-f0-9]{64}$/.test(signature),"INVALID_SIGNATURE",401);
  const expected=createHmac("sha256",process.env.SANDBOX_WEBHOOK_SECRET!).update(timestamp+".").update(raw).digest();
  ensure(timingSafeEqual(expected,Buffer.from(signature,"hex")),"INVALID_SIGNATURE",401);
}
export async function provider(path: string, payload: unknown) {
  ensure(enabled(),"SANDBOX_DISABLED",503);
  try {
    const resp=await fetch((process.env.SANDBOX_URL || "http://127.0.0.1:8386") + path,{
      method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+process.env.SANDBOX_INTERNAL_SECRET},
      body:JSON.stringify(payload),signal:AbortSignal.timeout(5000)});
    if(!resp.ok) throw new Error("Provider failed");
    return await resp.json();
  } catch { ensure(false,"SANDBOX_UNAVAILABLE",503); }
}
