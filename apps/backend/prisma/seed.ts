import "../src/env.js";
import { PrismaClient, Role } from "@prisma/client";

const prisma = new PrismaClient();
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;

const people = [
  [1, "admin", Role.ADMIN],
  [2, "owner", Role.OWNER],
  [3, "broker", Role.BROKER],
  [4, "prospect", Role.PROSPECT],
  [5, "tenant", Role.TENANT],
  [6, "facility", Role.FACILITY],
] as const;

async function seed() {
  await prisma.$transaction(async (tx) => {
    for (const [n, name, role] of people) {
      await tx.user.upsert({
        where: { id: id(n) },
        create: { id: id(n), email: `${name}@propertysphere.example`, displayName: `Demo ${name}`, role },
        update: {},
      });
    }
    await tx.property.upsert({
      where: { id: id(10) },
      create: {
        id: id(10), ownerId: id(2), slug: "cedar-residences-demo", name: "Cedar Residences (Demo)",
        address: "Synthetic address", city: "Indore", state: "Madhya Pradesh", postalCode: "000000",
        latitude: "22.719600", longitude: "75.857700", valuation: "5500000.00",
      },
      update: {},
    });
    await tx.propertyBroker.upsert({ where: { propertyId_brokerId: { propertyId: id(10), brokerId: id(3) } }, create: { propertyId: id(10), brokerId: id(3) }, update: {} });
    await tx.propertyFacility.upsert({ where: { propertyId_managerId: { propertyId: id(10), managerId: id(6) } }, create: { propertyId: id(10), managerId: id(6) }, update: {} });
    for (const [n, code] of [[11, "A-101"], [12, "A-102"]] as const) {
      await tx.unit.upsert({ where: { id: id(n) }, create: { id: id(n), propertyId: id(10), code, bedrooms: 2, areaSqFt: 950, askingRent: 18000 }, update: {} });
    }
    await tx.listing.upsert({ where: { id: id(13) }, create: { id: id(13), unitId: id(11), title: "Two-bedroom apartment", description: "Synthetic listing for development", monthlyRent: 18000, status: "PUBLISHED", publishedAt: new Date("2026-12-01T00:00:00Z") }, update: {} });
    await tx.listingRevision.upsert({ where: { listingId_version: { listingId: id(13), version: 1 } }, create: { id: id(14), listingId: id(13), version: 1, snapshot: { title: "Two-bedroom apartment", monthlyRent: "18000.00", status: "PUBLISHED" } }, update: {} });
    await tx.inquiry.upsert({ where: { id: id(15) }, create: { id: id(15), listingId: id(13), prospectId: id(4), message: "Can I arrange a visit?" }, update: {} });
    await tx.siteVisit.upsert({ where: { id: id(16) }, create: { id: id(16), listingId: id(13), prospectId: id(4), scheduledAt: new Date("2027-01-05T10:00:00Z") }, update: {} });
    await tx.rentalApplication.upsert({ where: { id: id(17) }, create: { id: id(17), unitId: id(12), applicantId: id(5), status: "APPROVED", decidedAt: new Date("2026-12-01T00:00:00Z") }, update: {} });
    await tx.lease.upsert({ where: { id: id(18) }, create: {
      id: id(18), unitId: id(12), tenantId: id(5), applicationId: id(17), status: "ACTIVE",
      startsOn: new Date("2026-12-01"), endsOn: new Date("2027-12-01"), signedAt: new Date("2026-12-01T00:00:00Z"), monthlyRent: 18000,
    }, update: {} });
    await tx.occupant.upsert({ where: { leaseId_userId: { leaseId: id(18), userId: id(5) } }, create: { id: id(19), leaseId: id(18), userId: id(5) }, update: {} });
    await tx.rentSchedule.upsert({ where: { leaseId_dueOn: { leaseId: id(18), dueOn: new Date("2027-01-01") } }, create: { id: id(20), leaseId: id(18), dueOn: new Date("2027-01-01"), amount: 18000 }, update: {} });
    await tx.deposit.upsert({ where: { leaseId: id(18) }, create: { id: id(21), leaseId: id(18), amount: 36000, status: "HELD" }, update: {} });
    await tx.maintenanceRequest.upsert({ where: { id: id(22) }, create: { id: id(22), unitId: id(12), leaseId: id(18), requesterId: id(5), assigneeId: id(6), title: "Leaking kitchen tap", description: "Synthetic maintenance ticket", status: "ASSIGNED" }, update: {} });
  }, { timeout: 30000 });
  console.log("Seed complete. Six synthetic user records; login is intentionally disabled until Phase 2.");
}
seed().catch((err) => {
  console.error("Database seed failed:", err instanceof Error ? err.name : "Unknown error");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
