import "../src/env.js";
import { Prisma, PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";

const prisma = new PrismaClient();
const rollback = new Error("Intentional test rollback");
type Tx = Prisma.TransactionClient;
afterAll(async () => prisma.$disconnect());

async function isolated(run: (tx: Tx) => Promise<void>) {
  try {
    await prisma.$transaction(async (tx) => {
      await run(tx);
      throw rollback;
    }, { timeout: 15000 });
  } catch (err) {
    if (err !== rollback) throw err;
  }
}

async function fixture(tx: Tx) {
  const mkUser = (role: "OWNER" | "TENANT") => tx.user.create({ data: { email: `${randomUUID()}@tests.propertysphere.example`, displayName: "Test fixture", role } });
  const owner = await mkUser("OWNER");
  const tenant = await mkUser("TENANT");
  const other = await mkUser("TENANT");
  const property = await tx.property.create({ data: { ownerId: owner.id, name: "Test", slug: randomUUID(), address: "Test", city: "Indore", state: "MP", postalCode: "000000" } });
  const unit = await tx.unit.create({ data: { propertyId: property.id, code: "A1", areaSqFt: 700, bedrooms: 1, askingRent: 12000 } });
  return { owner, tenant, other, property, unit };
}
type Fixture = Awaited<ReturnType<typeof fixture>>;
async function application(tx: Tx, f: Fixture, tenantId: string, status: "APPROVED" | "SUBMITTED" = "APPROVED") {
  return tx.rentalApplication.create({ data: { unitId: f.unit.id, applicantId: tenantId, status } });
}
function leaseData(f: Fixture, appId: string, tenantId: string, start = "2027-01-01", end = "2027-07-01"): Prisma.LeaseUncheckedCreateInput {
  return { unitId: f.unit.id, tenantId, applicationId: appId, startsOn: new Date(start), endsOn: new Date(end), status: "ACTIVE", monthlyRent: 12000, signedAt: new Date("2026-12-30T00:00:00Z") };
}
describe("PostgreSQL invariants", () => {
  it("stores related records and exact decimals, rolling back test data", async () => isolated(async (tx) => {
    const f = await fixture(tx);
    const a = await application(tx, f, f.tenant.id);
    const lease = await tx.lease.create({ data: leaseData(f, a.id, f.tenant.id) });
    const rent = await tx.rentSchedule.create({ data: { leaseId: lease.id, dueOn: new Date("2027-01-01"), amount: "12000.25" } });
    expect(rent.amount.toFixed(2)).toBe("12000.25");
    expect(await tx.lease.findUnique({ where: { id: lease.id }, include: { tenant: true } }).then(l => l?.tenant.id)).toBe(f.tenant.id);
  }));
  it("rejects duplicate open applications", async () => isolated(async (tx) => {
    const f = await fixture(tx);
    await application(tx, f, f.tenant.id);
    await expect(application(tx, f, f.tenant.id, "SUBMITTED")).rejects.toMatchObject({ code: "P2002" });
  }));
  it("rejects overlapping active leases", async () => isolated(async (tx) => {
    const f = await fixture(tx);
    const a = await application(tx, f, f.tenant.id);
    const b = await application(tx, f, f.other.id);
    await tx.lease.create({ data: leaseData(f, a.id, f.tenant.id) });
    await expect(tx.lease.create({ data: leaseData(f, b.id, f.other.id, "2027-06-01", "2027-12-01") })).rejects.toThrow(/active_lease_no_overlap|exclusion/i);
  }));
  it("allows back-to-back active lease date ranges", async () => isolated(async (tx) => {
    const f = await fixture(tx);
    const a = await application(tx, f, f.tenant.id);
    const b = await application(tx, f, f.other.id);
    await tx.lease.create({ data: leaseData(f, a.id, f.tenant.id) });
    await tx.lease.create({ data: leaseData(f, b.id, f.other.id, "2027-07-01", "2027-12-01") });
    expect(await tx.lease.count({ where: { unitId: f.unit.id } })).toBe(2);
  }));
  it("rejects a lease without approved application", async () => isolated(async (tx) => {
    const f = await fixture(tx);
    const a = await application(tx, f, f.tenant.id, "SUBMITTED");
    await expect(tx.lease.create({ data: leaseData(f, a.id, f.tenant.id) })).rejects.toThrow(/requires approved application/i);
  }));
  it("rejects an active lease without signedAt", async () => isolated(async (tx) => {
    const f = await fixture(tx);
    const a = await application(tx, f, f.tenant.id);
    await expect(tx.lease.create({ data: { ...leaseData(f, a.id, f.tenant.id), signedAt: null } })).rejects.toThrow(/lease_signed_ck/i);
  }));
  it("rejects wrong applicant on lease through the composite FK", async () => isolated(async (tx) => {
    const f = await fixture(tx);
    const a = await application(tx, f, f.tenant.id);
    await expect(tx.lease.create({ data: leaseData(f, a.id, f.other.id) })).rejects.toMatchObject({ code: "P2003" });
  }));
  it("rejects a negative rent", async () => isolated(async (tx) => {
    const f = await fixture(tx);
    await expect(tx.unit.create({ data: { propertyId: f.property.id, code: "BAD", bedrooms: 0, areaSqFt: 500, askingRent: -1 } })).rejects.toThrow(/unit_rent_ck/i);
  }));
  it("rejects inverted lease dates", async () => isolated(async (tx) => {
    const f = await fixture(tx);
    const a = await application(tx, f, f.tenant.id);
    await expect(tx.lease.create({ data: leaseData(f, a.id, f.tenant.id, "2027-07-01", "2027-01-01") })).rejects.toThrow(/lease_dates_ck|range lower bound/i);
  }));
  it("prevents revoking approval while a lease is active", async () => isolated(async (tx) => {
    const f = await fixture(tx);
    const a = await application(tx, f, f.tenant.id);
    await tx.lease.create({ data: leaseData(f, a.id, f.tenant.id) });
    await expect(tx.rentalApplication.update({ where: { id: a.id }, data: { status: "REJECTED" } })).rejects.toThrow(/cannot revoke application approval/i);
  }));
  it("prevents duplicate provider payment references", async () => isolated(async (tx) => {
    const f = await fixture(tx);
    const a = await application(tx, f, f.tenant.id);
    const lease = await tx.lease.create({ data: leaseData(f, a.id, f.tenant.id) });
    const rent = await tx.rentSchedule.create({ data: { leaseId: lease.id, dueOn: new Date("2027-01-01"), amount: 12000 } });
    const payment = { rentScheduleId: rent.id, provider: "sandbox", reference: randomUUID(), amount: 12000 };
    await tx.payment.create({ data: payment });
    await expect(tx.payment.create({ data: payment })).rejects.toMatchObject({ code: "P2002" });
  }));
});
