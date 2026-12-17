import "../src/env.js";
import { PrismaClient } from "@prisma/client";
import { dateOnly, rentRows } from "../src/lifecycle-rules.js";

const db = new PrismaClient();
const id = (n: number) =>
  "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
async function run() {
  if (process.env.NODE_ENV === "production")
    throw new Error("Demo seed is disabled in production");
  const lease = await db.lease.findUnique({ where: { id: id(18) } });
  // Only expand the original unchanged synthetic lease. Existing rows, payments,
  // credentials and user edits are preserved.
  if (
    !lease ||
    lease.unitId !== id(12) ||
    lease.tenantId !== id(5) ||
    lease.status !== "ACTIVE" ||
    lease.startsOn.toISOString().slice(0, 10) !== "2026-12-01" ||
    lease.endsOn.toISOString().slice(0, 10) !== "2027-12-01" ||
    !lease.monthlyRent.equals(18000) ||
    lease.currency !== "INR"
  ) {
    console.log(
      "Original Phase 1 demo lease missing or modified; no schedule changes made.",
    );
    return;
  }
  const result = await db.rentSchedule.createMany({
    data: rentRows(
      lease.id,
      lease.startsOn,
      lease.endsOn,
      lease.monthlyRent,
      dateOnly(new Date()),
    ),
    skipDuplicates: true,
  });
  console.log("Demo schedules added:", result.count);
}
run()
  .catch(() => {
    console.error("Phase 3 demo schedule setup failed.");
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
