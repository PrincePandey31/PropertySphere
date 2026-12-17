import "../src/env.js";
import { PrismaClient } from "@prisma/client";
import { hash } from "../src/security.js";
const db = new PrismaClient();
async function run() {
  const password = process.env.PROPERTY_DEMO_PASSWORD;
  if (
    !password ||
    password.length < 12 ||
    password.length > 128 ||
    process.env.NODE_ENV === "production"
  )
    throw Error("Local demo password must have 12-128 characters");
  const updates = [];
  for (const [i, name] of [
    "admin",
    "owner",
    "broker",
    "prospect",
    "tenant",
    "facility",
  ].entries()) {
    const id = "00000000-0000-4000-8000-" + String(i + 1).padStart(12, "0");
    updates.push(
      db.user.update({
        where: { id, email: name + "@propertysphere.example" },
        data: { passwordHash: await hash(password) },
      }),
      db.session.deleteMany({ where: { userId: id } }),
    );
  }
  await db.$transaction(updates);
  console.log("Six demo passwords set. Previous sessions revoked.");
}
run()
  .catch(() => {
    console.error("Enrollment failed. Check seed data and password length.");
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
