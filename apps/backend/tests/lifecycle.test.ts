import "../src/env.js";
import { PrismaClient, Role } from "@prisma/client";
import { expect, it, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { hash, token } from "../src/security.js";
import { dateOnly, monthFrom } from "../src/lifecycle-rules.js";

const db = new PrismaClient();
afterAll(() => db.$disconnect());
const prefix = "/api/v1";
const date = (d: Date) => d.toISOString().slice(0, 10);
const today = dateOnly(new Date());
const nextMonth = monthFrom(today, 1);
const later = monthFrom(today, 2);
const third = monthFrom(today, 3);

async function fixture() {
  const app = createApp(
    { database: async () => true, redis: async () => true },
    db,
  );
  const api = request(app);
  const password = token(),
    passwordHash = await hash(password);
  const users: string[] = [];
  let propertyId: string | undefined;
  async function login(role: Role) {
    const email = token() + "@tests.propertysphere.example";
    const user = await db.user.create({
      data: { email, role, displayName: "Lifecycle fixture", passwordHash },
    });
    users.push(user.id);
    const auth = {
      Authorization:
        "Bearer " +
        (
          await api
            .post(prefix + "/auth/login")
            .send({ email, password })
            .expect(200)
        ).body.accessToken,
    };
    return { id: user.id, email, auth };
  }
  async function clean() {
    if (propertyId) {
      const unit = { propertyId },
        lease = { unit };
      await db.$transaction(async (tx) => {
        await tx.leaseRenewal.deleteMany({ where: { lease } });
        await tx.payment.deleteMany({ where: { rentSchedule: { lease } } });
        await tx.rentSchedule.deleteMany({ where: { lease } });
        await tx.deposit.deleteMany({ where: { lease } });
        await tx.document.deleteMany({ where: { lease } });
        await tx.maintenanceRequest.deleteMany({ where: { unit } });
        await tx.occupant.deleteMany({ where: { lease } });
        await tx.lease.deleteMany({ where: { unit } });
        await tx.rentalApplication.deleteMany({ where: { unit } });
        await tx.inquiry.deleteMany({ where: { listing: { unit } } });
        await tx.siteVisit.deleteMany({ where: { listing: { unit } } });
        await tx.listingRevision.deleteMany({ where: { listing: { unit } } });
        await tx.listing.deleteMany({ where: { unit } });
        await tx.unit.deleteMany({ where: unit });
        await tx.propertyBroker.deleteMany({ where: { propertyId } });
        await tx.propertyFacility.deleteMany({ where: { propertyId } });
        await tx.property.delete({ where: { id: propertyId } });
      });
    }
    await db.user.deleteMany({ where: { id: { in: users } } });
  }
  try {
    const owner = await login("OWNER"),
      otherOwner = await login("OWNER"),
      prospect = await login("PROSPECT"),
      otherProspect = await login("PROSPECT"),
      broker = await login("BROKER"),
      facility = await login("FACILITY"),
      otherFacility = await login("FACILITY"),
      admin = await login("ADMIN");
    const property = await db.property.create({
      data: {
        ownerId: owner.id,
        slug: token(),
        name: "Lifecycle demo",
        city: "Indore",
        state: "MP",
        postalCode: "000000",
        address: "Synthetic",
      },
    });
    propertyId = property.id;
    const unit = await db.unit.create({
      data: {
        propertyId,
        code: "TEST1",
        areaSqFt: 900,
        bedrooms: 2,
        askingRent: 18000,
      },
    });
    const listing = await db.listing.create({
      data: {
        unitId: unit.id,
        title: "Lifecycle demo",
        description: "Synthetic",
        status: "PUBLISHED",
        monthlyRent: 18000,
        publishedAt: new Date(),
      },
    });
    await api
      .put(prefix + "/properties/" + propertyId + "/assignments")
      .set(owner.auth)
      .send({ email: broker.email, role: "BROKER", assigned: true })
      .expect(204);
    await api
      .put(prefix + "/properties/" + propertyId + "/assignments")
      .set(owner.auth)
      .send({ email: facility.email, role: "FACILITY", assigned: true })
      .expect(204);
    return {
      api,
      clean,
      login,
      owner,
      otherOwner,
      prospect,
      otherProspect,
      broker,
      facility,
      otherFacility,
      admin,
      property,
      unit,
      listing,
    };
  } catch (e) {
    await clean();
    throw e;
  }
}
type F = Awaited<ReturnType<typeof fixture>>;
async function approved(f: F, applicant = f.prospect) {
  const a = (
    await f.api
      .post(prefix + "/applications")
      .set(applicant.auth)
      .send({ listingId: f.listing.id })
      .expect(201)
  ).body;
  await f.api
    .patch(prefix + "/applications/" + a.id + "/status")
    .set(f.owner.auth)
    .send({ status: "APPROVED" })
    .expect(200);
  return a;
}
async function draft(
  f: F,
  applicationId: string,
  depositAmount = 0,
  startsOn = today,
  endsOn = nextMonth,
) {
  return (
    await f.api
      .post(prefix + "/leases")
      .set(f.owner.auth)
      .send({
        applicationId,
        startsOn: date(startsOn),
        endsOn: date(endsOn),
        monthlyRent: 18000,
        depositAmount,
      })
      .expect(201)
  ).body;
}
async function sign(f: F, leaseId: string, who = f.prospect) {
  await f.api
    .post(prefix + "/leases/" + leaseId + "/sign")
    .set(who.auth)
    .send({ accept: true })
    .expect(200);
}
it("routes inquiries and visits, protects application decisions, and completes activation, payments, renewal and maintenance", async () => {
  const f = await fixture();
  const {
    api,
    listing,
    prospect,
    otherProspect,
    owner,
    broker,
    otherOwner,
    facility,
    otherFacility,
    admin,
  } = f;
  try {
    await api.get(prefix + "/inquiries").expect(401);
    const inquiry = (
      await api
        .post(prefix + "/inquiries")
        .set(prospect.auth)
        .send({ listingId: listing.id, message: "Availability?" })
        .expect(201)
    ).body;
    expect(
      (
        await api
          .get(prefix + "/inquiries")
          .set(broker.auth)
          .expect(200)
      ).body.some((r: any) => r.id === inquiry.id),
    ).toBe(true);
    expect(
      (
        await api
          .get(prefix + "/inquiries")
          .set(otherProspect.auth)
          .expect(200)
      ).body,
    ).toEqual([]);
    await api
      .patch(prefix + "/inquiries/" + inquiry.id + "/status")
      .set(otherOwner.auth)
      .send({ status: "CONTACTED" })
      .expect(404);
    await api
      .patch(prefix + "/inquiries/" + inquiry.id + "/status")
      .set(broker.auth)
      .send({ status: "CONTACTED" })
      .expect(200);
    const scheduledAt = new Date(Date.now() + 3600000).toISOString();
    const visit = (
      await api
        .post(prefix + "/visits")
        .set(prospect.auth)
        .send({ listingId: listing.id, scheduledAt })
        .expect(201)
    ).body;
    await api
      .post(prefix + "/visits")
      .set(prospect.auth)
      .send({ listingId: listing.id, scheduledAt })
      .expect(409);
    await api
      .patch(prefix + "/visits/" + visit.id + "/status")
      .set(broker.auth)
      .send({ status: "COMPLETED" })
      .expect(409);
    await api
      .patch(prefix + "/visits/" + visit.id + "/status")
      .set(prospect.auth)
      .send({ status: "CANCELLED" })
      .expect(200);
    const nextVisit = (
      await api
        .post(prefix + "/visits")
        .set(prospect.auth)
        .send({ listingId: listing.id, scheduledAt })
        .expect(201)
    ).body;
    await db.siteVisit.update({
      where: { id: nextVisit.id },
      data: { scheduledAt: new Date(Date.now() - 60000) },
    });
    await api
      .patch(prefix + "/visits/" + nextVisit.id + "/status")
      .set(broker.auth)
      .send({ status: "COMPLETED" })
      .expect(200);
    await api
      .post(prefix + "/applications")
      .set(otherProspect.auth)
      .send({ listingId: listing.id, inquiryId: inquiry.id })
      .expect(404);
    const application = (
      await api
        .post(prefix + "/applications")
        .set(prospect.auth)
        .send({ listingId: listing.id, inquiryId: inquiry.id })
        .expect(201)
    ).body;
    expect(application.sourceInquiryId).toBe(inquiry.id);
    expect(
      (await db.inquiry.findUniqueOrThrow({ where: { id: inquiry.id } }))
        .status,
    ).toBe("CLOSED");
    await api
      .post(prefix + "/applications")
      .set(prospect.auth)
      .send({ listingId: listing.id })
      .expect(409);
    await api
      .patch(prefix + "/applications/" + application.id + "/status")
      .set(otherOwner.auth)
      .send({ status: "APPROVED" })
      .expect(404);
    await api
      .patch(prefix + "/applications/" + application.id + "/status")
      .set(broker.auth)
      .send({ status: "APPROVED" })
      .expect(403);
    await api
      .post(prefix + "/leases")
      .set(owner.auth)
      .send({
        applicationId: application.id,
        startsOn: date(today),
        endsOn: date(later),
        monthlyRent: 18000,
        depositAmount: 36000,
      })
      .expect(409);
    await api
      .patch(prefix + "/applications/" + application.id + "/status")
      .set(owner.auth)
      .send({ status: "APPROVED" })
      .expect(200);
    const lease = await draft(f, application.id, 36000, today, later);
    const path = prefix + "/leases/" + lease.id,
      depositPath = prefix + "/deposits/" + lease.deposit.id + "/status";
    await api
      .post(path + "/activate")
      .set(owner.auth)
      .expect(409);
    await api
      .post(path + "/sign")
      .set(otherProspect.auth)
      .send({ accept: true })
      .expect(404);
    await sign(f, lease.id);
    await api
      .post(path + "/activate")
      .set(owner.auth)
      .expect(409);
    await api
      .patch(depositPath)
      .set(owner.auth)
      .send({ status: "HELD" })
      .expect(200);
    await api
      .post(path + "/activate")
      .set(owner.auth)
      .expect(200);
    await api
      .post(path + "/activate")
      .set(owner.auth)
      .expect(409);
    expect(
      (
        await api
          .get(prefix + "/auth/me")
          .set(prospect.auth)
          .expect(200)
      ).body.role,
    ).toBe("TENANT");
    expect(await db.rentSchedule.count({ where: { leaseId: lease.id } })).toBe(
      2,
    );
    expect(
      (
        await api
          .get(prefix + "/listings")
          .set(prospect.auth)
          .expect(200)
      ).body.some((r: any) => r.id === listing.id),
    ).toBe(false);
    expect(
      (
        await api
          .get(prefix + "/leases")
          .set(otherProspect.auth)
          .expect(200)
      ).body,
    ).toEqual([]);
    const rents = (
      await api
        .get(prefix + "/rent")
        .set(prospect.auth)
        .expect(200)
    ).body;
    const rentId = rents[0].id,
      reference = token();
    await api
      .post(prefix + "/rent/" + rentId + "/record-payment")
      .set(otherOwner.auth)
      .send({ amount: 18000, reference })
      .expect(404);
    await api
      .post(prefix + "/rent/" + rentId + "/record-payment")
      .set(owner.auth)
      .send({ amount: 1, reference })
      .expect(400);
    const payment = (
      await api
        .post(prefix + "/rent/" + rentId + "/record-payment")
        .set(owner.auth)
        .send({ amount: 18000, reference })
        .expect(201)
    ).body;
    expect(
      (
        await api
          .post(prefix + "/rent/" + rentId + "/record-payment")
          .set(owner.auth)
          .send({ amount: 18000, reference })
          .expect(200)
      ).body.id,
    ).toBe(payment.id);
    await api
      .post(prefix + "/rent/" + rentId + "/record-payment")
      .set(owner.auth)
      .send({ amount: 18000, reference: token() })
      .expect(409);
    expect(await db.payment.count({ where: { rentScheduleId: rentId } })).toBe(
      1,
    );
    await api
      .post(prefix + "/rent/" + rents[1].id + "/record-payment")
      .set(owner.auth)
      .send({ amount: 18000, reference })
      .expect(409);
    await api
      .patch(depositPath)
      .set(owner.auth)
      .send({ status: "REFUNDED" })
      .expect(409);
    const offer = (
      await api
        .post(path + "/renewals")
        .set(owner.auth)
        .send({ newEnd: date(third) })
        .expect(201)
    ).body;
    await api
      .post(path + "/renewals")
      .set(owner.auth)
      .send({ newEnd: date(third) })
      .expect(409);
    await api
      .post(prefix + "/renewals/" + offer.id + "/accept")
      .set(otherProspect.auth)
      .send({ accept: true })
      .expect(404);
    await api
      .post(prefix + "/renewals/" + offer.id + "/accept")
      .set(prospect.auth)
      .send({ accept: true })
      .expect(200);
    await api
      .post(prefix + "/renewals/" + offer.id + "/accept")
      .set(prospect.auth)
      .send({ accept: true })
      .expect(409);
    expect(await db.rentSchedule.count({ where: { leaseId: lease.id } })).toBe(
      3,
    );
    const ticket = (
      await api
        .post(prefix + "/maintenance")
        .set(prospect.auth)
        .send({
          unitId: f.unit.id,
          title: "Water leak",
          description: "Synthetic incident",
        })
        .expect(201)
    ).body;
    await api
      .post(prefix + "/maintenance")
      .set(otherProspect.auth)
      .send({ unitId: f.unit.id, title: "Leak", description: "Denied" })
      .expect(404);
    const ticketPath = prefix + "/maintenance/" + ticket.id;
    await api
      .post(ticketPath + "/assign")
      .set(owner.auth)
      .send({ managerId: otherFacility.id })
      .expect(404);
    await api
      .post(ticketPath + "/assign")
      .set(owner.auth)
      .send({ managerId: facility.id })
      .expect(200);
    await api
      .put(prefix + "/properties/" + f.property.id + "/assignments")
      .set(owner.auth)
      .send({ role: "FACILITY", email: facility.email, assigned: false })
      .expect(409);
    await api
      .patch(ticketPath + "/status")
      .set(otherFacility.auth)
      .send({ status: "IN_PROGRESS" })
      .expect(404);
    await api
      .patch(ticketPath + "/status")
      .set(facility.auth)
      .send({ status: "IN_PROGRESS" })
      .expect(200);
    await api
      .patch(ticketPath + "/status")
      .set(facility.auth)
      .send({ status: "RESOLVED", cost: 500 })
      .expect(200);
    await api
      .patch(ticketPath + "/status")
      .set(prospect.auth)
      .send({ status: "CLOSED" })
      .expect(200);
    expect(
      (
        await api
          .get(prefix + "/maintenance")
          .set(admin.auth)
          .expect(200)
      ).body.some((r: any) => r.id === ticket.id),
    ).toBe(true);
  } finally {
    await f.clean();
  }
}, 60000);

it("activates exactly one competing lease, with no partial rent or occupant records", async () => {
  const f = await fixture();
  try {
    const a = await approved(f),
      b = await approved(f, f.otherProspect);
    const first = await draft(f, a.id),
      second = await draft(f, b.id);
    await sign(f, first.id);
    await sign(f, second.id, f.otherProspect);
    const results = await Promise.all(
      [first, second].map((l) =>
        f.api.post(prefix + "/leases/" + l.id + "/activate").set(f.owner.auth),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      await db.lease.count({ where: { unitId: f.unit.id, status: "ACTIVE" } }),
    ).toBe(1);
    const failed = results[0].status === 409 ? first : second;
    expect(await db.rentSchedule.count({ where: { leaseId: failed.id } })).toBe(
      0,
    );
    expect(await db.occupant.count({ where: { leaseId: failed.id } })).toBe(0);
  } finally {
    await f.clean();
  }
}, 60000);

it("ends expired leases, records overdue rent and settles deposits while retaining history", async () => {
  const f = await fixture();
  try {
    const a = await approved(f);
    const lease = await db.lease.create({
      data: {
        applicationId: a.id,
        unitId: f.unit.id,
        tenantId: f.prospect.id,
        status: "ACTIVE",
        startsOn: new Date("2020-01-01"),
        endsOn: new Date("2020-02-01"),
        monthlyRent: 18000,
        signedAt: new Date("2019-12-31"),
        deposit: { create: { amount: 18000, status: "HELD" } },
        rent: { create: { amount: 18000, dueOn: new Date("2020-01-01") } },
      },
      include: { deposit: true, rent: true },
    });
    const res = await f.api
      .get(prefix + "/rent")
      .set(f.prospect.auth)
      .expect(200);
    expect(res.body.find((r: any) => r.id === lease.rent[0].id).status).toBe(
      "OVERDUE",
    );
    await f.api
      .post(prefix + "/rent/refresh-overdue")
      .set(f.owner.auth)
      .expect(200);
    expect(
      (
        await db.rentSchedule.findUniqueOrThrow({
          where: { id: lease.rent[0].id },
        })
      ).status,
    ).toBe("OVERDUE");
    await f.api
      .post(prefix + "/leases/" + lease.id + "/end")
      .set(f.owner.auth)
      .expect(200);
    await f.api
      .patch(prefix + "/deposits/" + lease.deposit!.id + "/status")
      .set(f.owner.auth)
      .send({ status: "REFUNDED" })
      .expect(200);
    expect(
      (await db.rentalApplication.findUniqueOrThrow({ where: { id: a.id } }))
        .status,
    ).toBe("CLOSED");
    await f.api
      .post(prefix + "/applications")
      .set(f.prospect.auth)
      .send({ listingId: f.listing.id })
      .expect(201);
  } finally {
    await f.clean();
  }
}, 60000);

it("cancels signed leases and only permits renewal extensions without overlap", async () => {
  const f = await fixture();
  try {
    const a = await approved(f),
      b = await approved(f, f.otherProspect);
    const first = await draft(f, a.id),
      second = await draft(f, b.id, 0, nextMonth, later);
    await sign(f, first.id);
    await sign(f, second.id, f.otherProspect);
    for (const l of [first, second])
      await f.api
        .post(prefix + "/leases/" + l.id + "/activate")
        .set(f.owner.auth)
        .expect(200);
    await f.api
      .post(prefix + "/leases/" + first.id + "/renewals")
      .set(f.owner.auth)
      .send({ newEnd: date(later) })
      .expect(409);
    await f.api
      .post(prefix + "/leases/" + first.id + "/cancel")
      .set(f.owner.auth)
      .expect(409);
    // A third future lease can be cancelled before activation.
    const extra = await f.login("PROSPECT");
    const extraApp = await db.rentalApplication.create({
      data: { unitId: f.unit.id, applicantId: extra.id, status: "APPROVED" },
    });
    const extraLease = await draft(f, extraApp.id, 0, later, third);
    await sign(f, extraLease.id, extra);
    await f.api
      .post(prefix + "/leases/" + extraLease.id + "/cancel")
      .set(f.owner.auth)
      .expect(200);
    expect(
      (
        await db.rentalApplication.findUniqueOrThrow({
          where: { id: extraApp.id },
        })
      ).status,
    ).toBe("CLOSED");
  } finally {
    await f.clean();
  }
}, 60000);
