import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
const derive = promisify(scrypt);
export const token = () => randomBytes(32).toString("hex");
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
export async function hash(password: string, salt = token()) {
  return (
    salt + "." + ((await derive(password, salt, 64)) as Buffer).toString("hex")
  );
}
export async function verify(password: string, stored?: string | null) {
  const candidate = await hash(password, stored?.split(".")[0]);
  return (
    !!stored &&
    candidate.length === stored.length &&
    timingSafeEqual(Buffer.from(candidate), Buffer.from(stored))
  );
}
