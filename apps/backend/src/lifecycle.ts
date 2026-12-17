import { Router, type Response } from "express";
import { Prisma, PrismaClient, Role } from "@prisma/client";
import { z } from "zod";
import {
  dateOnly,
  DomainError,
  ensure,
  requireRecord,
  rentRows,
  validTerm,
} from "./lifecycle-rules.js";

const uuid = z.string().uuid();
const text = z.string().trim().min(1).max(2000);
const title = z.string().trim().min(1).max(120);
const decimal = z
  .number()
  .nonnegative()
  .max(9999999999.99)
  .refine((n) => Number(n.toFixed(2)) === n);
const money = decimal.refine((n) => n > 0);
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (s) =>
      !Number.isNaN(Date.parse(s)) &&
      new Date(s).toISOString().slice(0, 10) === s,
  )
  .transform((s) => new Date(s));
const timestamp = z
  .string()
  .datetime({ offset: true })
  .transform((s) => new Date(s));
const paging = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
const ref = z
  .string()
  .trim()
  .min(4)
  .max(120)
  .regex(/^[A-Za-z0-9._-]+$/);
const nowDay = () => dateOnly(new Date());
type Actor = { id: string; role: Role };
type Tx = Prisma.TransactionClient;

const actor = (res: Response): Actor => res.locals.session.user;
function role(u: Actor, ...allowed: Role[]) {
  ensure(allowed.includes(u.role), "FORBIDDEN", 403);
}
function audience(u: Actor) {
  return u.role === "PROSPECT" || u.role === "TENANT";
}
function ownerProperty(u: Actor): Prisma.PropertyWhereInput {
  return { ownerId: u.id };
}
function salesProperty(u: Actor): Prisma.PropertyWhereInput {
  return u.role === "ADMIN"
    ? {}
    : u.role === "OWNER"
      ? ownerProperty(u)
      : u.role === "BROKER"
        ? { brokers: { some: { brokerId: u.id } } }
        : { id: { in: [] } };
}
function salesRead(u: Actor): Prisma.InquiryWhereInput {
  return audience(u)
    ? { prospectId: u.id }
    : { listing: { unit: { property: salesProperty(u) } } };
}
function visitRead(u: Actor): Prisma.SiteVisitWhereInput {
  return audience(u)
    ? { prospectId: u.id }
    : { listing: { unit: { property: salesProperty(u) } } };
}
function applicationRead(u: Actor): Prisma.RentalApplicationWhereInput {
  return audience(u)
    ? { applicantId: u.id }
    : { unit: { property: salesProperty(u) } };
}
function leaseRead(u: Actor): Prisma.LeaseWhereInput {
  return audience(u)
    ? { tenantId: u.id }
    : u.role === "ADMIN"
      ? {}
      : u.role === "OWNER"
        ? { unit: { property: ownerProperty(u) } }
        : { id: { in: [] } };
}
function maintenanceRead(u: Actor): Prisma.MaintenanceRequestWhereInput {
  return u.role === "ADMIN"
    ? {}
    : u.role === "OWNER"
      ? { unit: { property: ownerProperty(u) } }
      : u.role === "FACILITY"
        ? { unit: { property: { facility: { some: { managerId: u.id } } } } }
        : audience(u)
          ? { requesterId: u.id }
          : { id: { in: [] } };
}
function pagination(query: unknown) {
  const { page, limit } = paging.parse(query);
  return { take: limit, skip: (page - 1) * limit };
}
const unitSummary = {
  id: true,
  code: true,
  property: { select: { id: true, name: true, city: true } },
} as const;
const listingSummary = {
  id: true,
  title: true,
  unit: { select: unitSummary },
} as const;
const personSummary = { id: true, displayName: true } as const;
function visibleListing(id: string): Prisma.ListingWhereInput {
  const today = nowDay();
  return {
    id,
    status: "PUBLISHED",
    unit: {
      status: "AVAILABLE",
      leases: {
        none: {
          status: "ACTIVE",
          startsOn: { lte: today },
          endsOn: { gt: today },
        },
      },
    },
  };
}
async function atomic<T>(
  db: PrismaClient,
  action: (tx: Tx) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(action, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        timeout: 12000,
      });
    } catch (err) {
      if (
        !(err instanceof Prisma.PrismaClientKnownRequestError) ||
        err.code !== "P2034" ||
        attempt >= 2
      )
        throw err;
    }
  }
}

export function lifecycleRoutes(db: PrismaClient) {
  const r = Router();

  // Owners manage the assignments on their own properties.
  r.get("/properties/:id/assignments", async (req, res) => {
    const u = actor(res);
    role(u, "ADMIN", "OWNER");
    const property = requireRecord(
      await db.property.findFirst({
        where: {
          id: uuid.parse(req.params.id),
          ...(u.role === "OWNER" ? ownerProperty(u) : {}),
        },
        select: {
          brokers: { select: { broker: { select: personSummary } } },
          facility: { select: { manager: { select: personSummary } } },
        },
      }),
    );
    res.json(property);
  });
  r.put("/properties/:id/assignments", async (req, res) => {
    const u = actor(res);
    role(u, "OWNER");
    const propertyId = uuid.parse(req.params.id);
    const data = z
      .object({
        email: z.string().email().max(254),
        role: z.enum(["BROKER", "FACILITY"]),
        assigned: z.boolean(),
      })
      .strict()
      .parse(req.body);
    await atomic(db, async (tx) => {
      requireRecord(
        await tx.property.findFirst({
          where: { id: propertyId, ownerId: u.id },
          select: { id: true },
        }),
      );
      const person = requireRecord(
        await tx.user.findFirst({
          where: { email: data.email.toLowerCase(), role: data.role },
          select: { id: true },
        }),
      );
      if (data.role === "BROKER") {
        if (data.assigned)
          await tx.propertyBroker.upsert({
            where: { propertyId_brokerId: { propertyId, brokerId: person.id } },
            create: { propertyId, brokerId: person.id },
            update: {},
          });
        else
          await tx.propertyBroker.deleteMany({
            where: { propertyId, brokerId: person.id },
          });
      } else {
        if (data.assigned)
          await tx.propertyFacility.upsert({
            where: {
              propertyId_managerId: { propertyId, managerId: person.id },
            },
            create: { propertyId, managerId: person.id },
            update: {},
          });
        else {
          ensure(
            (await tx.maintenanceRequest.count({
              where: {
                unit: { propertyId },
                assigneeId: person.id,
                status: { in: ["ASSIGNED", "IN_PROGRESS"] },
              },
            })) === 0,
            "REASSIGN_OPEN_TICKETS_FIRST",
          );
          await tx.propertyFacility.deleteMany({
            where: { propertyId, managerId: person.id },
          });
        }
      }
    });
    res.sendStatus(204);
  });

  r.get("/inquiries", async (req, res) => {
    const u = actor(res);
    res.json(
      await db.inquiry.findMany({
        where: salesRead(u),
        include: {
          listing: { select: listingSummary },
          prospect: { select: personSummary },
        },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        ...pagination(req.query),
      }),
    );
  });
  r.post("/inquiries", async (req, res) => {
    const u = actor(res);
    role(u, "PROSPECT", "TENANT");
    const data = z
      .object({ listingId: uuid, message: text })
      .strict()
      .parse(req.body);
    const row = await atomic(db, async (tx) => {
      requireRecord(
        await tx.listing.findFirst({
          where: visibleListing(data.listingId),
          select: { id: true },
        }),
      );
      return tx.inquiry.create({ data: { ...data, prospectId: u.id } });
    });
    res.status(201).json(row);
  });
  r.patch("/inquiries/:id/status", async (req, res) => {
    const u = actor(res);
    role(u, "OWNER", "BROKER", "PROSPECT", "TENANT");
    const status = z
      .object({ status: z.enum(["CONTACTED", "CLOSED"]) })
      .strict()
      .parse(req.body).status;
    if (audience(u)) ensure(status === "CLOSED", "FORBIDDEN", 403);
    const id = uuid.parse(req.params.id);
    res.json(
      await atomic(db, async (tx) => {
        const row = requireRecord(
          await tx.inquiry.findFirst({ where: { id, AND: [salesRead(u)] } }),
        );
        ensure(
          row.status !== "CLOSED" &&
            (row.status !== "CONTACTED" || status === "CLOSED"),
          "INVALID_INQUIRY_TRANSITION",
        );
        return tx.inquiry.update({
          where: { id, status: row.status },
          data: { status },
        });
      }),
    );
  });

  r.get("/visits", async (req, res) => {
    res.json(
      await db.siteVisit.findMany({
        where: visitRead(actor(res)),
        include: {
          listing: { select: listingSummary },
          prospect: { select: personSummary },
        },
        orderBy: [{ scheduledAt: "desc" }, { id: "asc" }],
        ...pagination(req.query),
      }),
    );
  });
  r.post("/visits", async (req, res) => {
    const u = actor(res);
    role(u, "PROSPECT", "TENANT");
    const data = z
      .object({ listingId: uuid, scheduledAt: timestamp })
      .strict()
      .parse(req.body);
    ensure(data.scheduledAt > new Date(), "VISIT_MUST_BE_FUTURE", 400);
    res.status(201).json(
      await atomic(db, async (tx) => {
        requireRecord(
          await tx.listing.findFirst({
            where: visibleListing(data.listingId),
            select: { id: true },
          }),
        );
        return tx.siteVisit.create({ data: { ...data, prospectId: u.id } });
      }),
    );
  });
  r.patch("/visits/:id/status", async (req, res) => {
    const u = actor(res);
    role(u, "OWNER", "BROKER", "PROSPECT", "TENANT");
    const status = z
      .object({ status: z.enum(["COMPLETED", "CANCELLED"]) })
      .strict()
      .parse(req.body).status;
    if (audience(u)) ensure(status === "CANCELLED", "FORBIDDEN", 403);
    const id = uuid.parse(req.params.id);
    res.json(
      await atomic(db, async (tx) => {
        const row = requireRecord(
          await tx.siteVisit.findFirst({ where: { id, AND: [visitRead(u)] } }),
        );
        ensure(row.status === "SCHEDULED", "INVALID_VISIT_TRANSITION");
        if (status === "COMPLETED")
          ensure(row.scheduledAt <= new Date(), "VISIT_NOT_DUE");
        return tx.siteVisit.update({
          where: { id, status: "SCHEDULED" },
          data: { status },
        });
      }),
    );
  });

  r.get("/applications", async (req, res) => {
    res.json(
      await db.rentalApplication.findMany({
        where: applicationRead(actor(res)),
        include: {
          unit: { select: unitSummary },
          applicant: { select: personSummary },
          lease: { select: { id: true, status: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        ...pagination(req.query),
      }),
    );
  });
  r.post("/applications", async (req, res) => {
    const u = actor(res);
    role(u, "PROSPECT", "TENANT");
    const { listingId, inquiryId } = z
      .object({ listingId: uuid, inquiryId: uuid.optional() })
      .strict()
      .parse(req.body);
    res.status(201).json(
      await atomic(db, async (tx) => {
        const listing = requireRecord(
          await tx.listing.findFirst({
            where: visibleListing(listingId),
            select: { unitId: true },
          }),
        );
        if (inquiryId) {
          const inquiry = requireRecord(
            await tx.inquiry.findFirst({
              where: { id: inquiryId, listingId, prospectId: u.id },
            }),
          );
          ensure(inquiry.status !== "CLOSED", "INQUIRY_ALREADY_CLOSED");
          await tx.inquiry.update({
            where: { id: inquiryId, status: inquiry.status },
            data: { status: "CLOSED" },
          });
        }
        return tx.rentalApplication.create({
          data: {
            unitId: listing.unitId,
            applicantId: u.id,
            sourceInquiryId: inquiryId,
          },
        });
      }),
    );
  });
  r.patch("/applications/:id/status", async (req, res) => {
    const u = actor(res);
    role(u, "OWNER", "PROSPECT", "TENANT");
    const { status } = z
      .object({ status: z.enum(["APPROVED", "REJECTED", "WITHDRAWN"]) })
      .strict()
      .parse(req.body);
    ensure(
      u.role === "OWNER" ? status !== "WITHDRAWN" : status === "WITHDRAWN",
      "FORBIDDEN",
      403,
    );
    const id = uuid.parse(req.params.id);
    res.json(
      await atomic(db, async (tx) => {
        const row = requireRecord(
          await tx.rentalApplication.findFirst({
            where: { id, AND: [applicationRead(u)] },
          }),
        );
        ensure(row.status === "SUBMITTED", "INVALID_APPLICATION_TRANSITION");
        return tx.rentalApplication.update({
          where: { id, status: "SUBMITTED" },
          data: { status, decidedAt: new Date() },
        });
      }),
    );
  });

  r.get("/leases", async (req, res) => {
    res.json(
      await db.lease.findMany({
        where: leaseRead(actor(res)),
        include: {
          unit: { select: unitSummary },
          tenant: { select: personSummary },
          deposit: true,
          renewals: { orderBy: { createdAt: "desc" }, take: 10 },
        },
        orderBy: [{ startsOn: "desc" }, { id: "asc" }],
        ...pagination(req.query),
      }),
    );
  });
  r.post("/leases", async (req, res) => {
    const u = actor(res);
    role(u, "OWNER");
    const d = z
      .object({
        applicationId: uuid,
        startsOn: day,
        endsOn: day,
        monthlyRent: money,
        depositAmount: decimal,
      })
      .strict()
      .parse(req.body);
    validTerm(d.startsOn, d.endsOn);
    ensure(d.startsOn >= nowDay(), "LEASE_START_IN_PAST", 400);
    res.status(201).json(
      await atomic(db, async (tx) => {
        const a = requireRecord(
          await tx.rentalApplication.findFirst({
            where: {
              id: d.applicationId,
              unit: { property: ownerProperty(u) },
            },
            include: {
              unit: { include: { property: { select: { currency: true } } } },
              lease: { select: { id: true } },
            },
          }),
        );
        ensure(
          a.status === "APPROVED" && !a.lease && a.unit.status === "AVAILABLE",
          "APPLICATION_NOT_READY",
        );
        ensure(
          (await tx.lease.count({
            where: {
              unitId: a.unitId,
              status: "ACTIVE",
              startsOn: { lt: d.endsOn },
              endsOn: { gt: d.startsOn },
            },
          })) === 0,
          "LEASE_OVERLAP",
        );
        return tx.lease.create({
          data: {
            applicationId: a.id,
            unitId: a.unitId,
            tenantId: a.applicantId,
            startsOn: d.startsOn,
            endsOn: d.endsOn,
            monthlyRent: d.monthlyRent,
            currency: a.unit.property.currency,
            deposit: {
              create: {
                amount: d.depositAmount,
                status: d.depositAmount === 0 ? "HELD" : "PENDING",
              },
            },
          },
          include: { deposit: true },
        });
      }),
    );
  });
  r.post("/leases/:id/sign", async (req, res) => {
    const u = actor(res);
    role(u, "PROSPECT", "TENANT");
    z.object({ accept: z.literal(true) })
      .strict()
      .parse(req.body);
    const id = uuid.parse(req.params.id);
    res.json(
      await atomic(db, async (tx) => {
        const l = requireRecord(
          await tx.lease.findFirst({ where: { id, tenantId: u.id } }),
        );
        ensure(
          l.status === "DRAFT" && l.endsOn > nowDay(),
          "LEASE_NOT_SIGNABLE",
        );
        ensure((await tx.signatureEnvelope.count({where:{leaseId:id}}))===0, "SIGNATURE_ENVELOPE_REQUIRED");
        return tx.lease.update({
          where: { id, status: "DRAFT" },
          data: { status: "SIGNED", signedAt: new Date() },
        });
      }),
    );
  });
  r.post("/leases/:id/activate", async (req, res) => {
    const u = actor(res);
    role(u, "OWNER");
    const id = uuid.parse(req.params.id);
    res.json(
      await atomic(db, async (tx) => {
        const l = requireRecord(
          await tx.lease.findFirst({
            where: { id, unit: { property: ownerProperty(u) } },
            include: { deposit: true, unit: { select: { status: true } } },
          }),
        );
        ensure(
          l.status === "SIGNED" &&
            !!l.signedAt &&
            l.deposit?.status === "HELD" &&
            l.endsOn > nowDay() &&
            l.unit.status === "AVAILABLE",
          "LEASE_NOT_READY",
        );
        ensure(
          (await tx.lease.count({
            where: {
              id: { not: id },
              unitId: l.unitId,
              status: "ACTIVE",
              startsOn: { lt: l.endsOn },
              endsOn: { gt: l.startsOn },
            },
          })) === 0,
          "LEASE_OVERLAP",
        );
        const updated = await tx.lease.update({
          where: { id, status: "SIGNED" },
          data: { status: "ACTIVE" },
        });
        await tx.occupant.upsert({
          where: { leaseId_userId: { leaseId: id, userId: l.tenantId } },
          create: { leaseId: id, userId: l.tenantId },
          update: {},
        });
        await tx.rentSchedule.createMany({
          data: rentRows(id, l.startsOn, l.endsOn, l.monthlyRent, nowDay()),
        });
        await tx.user.updateMany({
          where: { id: l.tenantId, role: "PROSPECT" },
          data: { role: "TENANT" },
        });
        return updated;
      }),
    );
  });
  r.post("/leases/:id/cancel", async (req, res) => {
    const u = actor(res);
    role(u, "OWNER");
    const id = uuid.parse(req.params.id);
    res.json(
      await atomic(db, async (tx) => {
        const l = requireRecord(
          await tx.lease.findFirst({
            where: { id, unit: { property: ownerProperty(u) } },
            include: { deposit: true },
          }),
        );
        ensure(
          l.status === "DRAFT" || l.status === "SIGNED",
          "LEASE_NOT_CANCELLABLE",
        );
        const updated = await tx.lease.update({
          where: { id, status: l.status },
          data: { status: "CANCELLED" },
        });
        await tx.rentalApplication.update({
          where: { id: l.applicationId },
          data: { status: "CLOSED" },
        });
        return updated;
      }),
    );
  });
  r.post("/leases/:id/end", async (req, res) => {
    const u = actor(res);
    role(u, "OWNER");
    const id = uuid.parse(req.params.id);
    res.json(
      await atomic(db, async (tx) => {
        const l = requireRecord(
          await tx.lease.findFirst({
            where: { id, unit: { property: ownerProperty(u) } },
          }),
        );
        ensure(
          l.status === "ACTIVE" && l.endsOn <= nowDay(),
          "LEASE_NOT_READY_TO_END",
        );
        const updated = await tx.lease.update({
          where: { id, status: "ACTIVE" },
          data: { status: "ENDED" },
        });
        await tx.leaseRenewal.updateMany({
          where: { leaseId: id, status: "OFFERED" },
          data: { status: "CANCELLED" },
        });
        await tx.rentalApplication.update({
          where: { id: l.applicationId },
          data: { status: "CLOSED" },
        });
        return updated;
      }),
    );
  });

  r.get("/renewals", async (req, res) => {
    res.json(
      await db.leaseRenewal.findMany({
        where: { lease: leaseRead(actor(res)) },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        ...pagination(req.query),
      }),
    );
  });
  r.post("/leases/:id/renewals", async (req, res) => {
    const u = actor(res);
    role(u, "OWNER");
    const id = uuid.parse(req.params.id);
    const { newEnd } = z.object({ newEnd: day }).strict().parse(req.body);
    res.status(201).json(
      await atomic(db, async (tx) => {
        const l = requireRecord(
          await tx.lease.findFirst({
            where: { id, unit: { property: ownerProperty(u) } },
          }),
        );
        ensure(
          l.status === "ACTIVE" && l.endsOn > nowDay(),
          "LEASE_NOT_RENEWABLE",
        );
        validTerm(l.endsOn, newEnd);
        ensure(
          (await tx.lease.count({
            where: {
              unitId: l.unitId,
              id: { not: id },
              status: "ACTIVE",
              startsOn: { lt: newEnd },
              endsOn: { gt: l.endsOn },
            },
          })) === 0,
          "LEASE_OVERLAP",
        );
        return tx.leaseRenewal.create({
          data: { leaseId: id, previousEnd: l.endsOn, newEnd },
        });
      }),
    );
  });
  r.post("/renewals/:id/accept", async (req, res) => {
    const u = actor(res);
    role(u, "PROSPECT", "TENANT");
    z.object({ accept: z.literal(true) })
      .strict()
      .parse(req.body);
    const id = uuid.parse(req.params.id);
    res.json(
      await atomic(db, async (tx) => {
        const offer = requireRecord(
          await tx.leaseRenewal.findFirst({
            where: { id, lease: { tenantId: u.id } },
            include: { lease: true },
          }),
        );
        const l = offer.lease;
        ensure(
          offer.status === "OFFERED" &&
            l.status === "ACTIVE" &&
            l.endsOn > nowDay() &&
            l.endsOn.getTime() === offer.previousEnd.getTime(),
          "RENEWAL_NOT_ACCEPTABLE",
        );
        ensure(
          (await tx.lease.count({
            where: {
              unitId: l.unitId,
              id: { not: l.id },
              status: "ACTIVE",
              startsOn: { lt: offer.newEnd },
              endsOn: { gt: l.endsOn },
            },
          })) === 0,
          "LEASE_OVERLAP",
        );
        await tx.lease.update({
          where: { id: l.id, status: "ACTIVE", endsOn: offer.previousEnd },
          data: { endsOn: offer.newEnd },
        });
        await tx.rentSchedule.createMany({
          data: rentRows(
            l.id,
            offer.previousEnd,
            offer.newEnd,
            l.monthlyRent,
            nowDay(),
          ),
        });
        return tx.leaseRenewal.update({
          where: { id, status: "OFFERED" },
          data: { status: "ACCEPTED", acceptedAt: new Date() },
        });
      }),
    );
  });
  r.post("/renewals/:id/cancel", async (req, res) => {
    const u = actor(res);
    role(u, "OWNER");
    const id = uuid.parse(req.params.id);
    res.json(
      await db.leaseRenewal.update({
        where: {
          id,
          status: "OFFERED",
          lease: { unit: { property: ownerProperty(u) } },
        },
        data: { status: "CANCELLED" },
      }),
    );
  });

  r.get("/rent", async (req, res) => {
    const rows = await db.rentSchedule.findMany({
      where: { lease: leaseRead(actor(res)) },
      include: {
        lease: { select: { currency: true, unit: { select: unitSummary } } },
      },
      orderBy: [{ dueOn: "asc" }, { id: "asc" }],
      ...pagination(req.query),
    });
    res.json(
      rows.map((row) => ({
        ...row,
        status:
          row.status === "PENDING" && row.dueOn < nowDay()
            ? "OVERDUE"
            : row.status,
      })),
    );
  });
  r.post("/rent/refresh-overdue", async (_req, res) => {
    const u = actor(res);
    role(u, "OWNER", "ADMIN");
    res.json(
      await db.rentSchedule.updateMany({
        where: {
          lease: leaseRead(u),
          status: "PENDING",
          dueOn: { lt: nowDay() },
        },
        data: { status: "OVERDUE" },
      }),
    );
  });
  r.get("/payments", async (req, res) => {
    res.json(
      await db.payment.findMany({
        where: { rentSchedule: { lease: leaseRead(actor(res)) } },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        ...pagination(req.query),
      }),
    );
  });
  r.post("/rent/:id/record-payment", async (req, res) => {
    const u = actor(res);
    role(u, "OWNER");
    const rentId = uuid.parse(req.params.id);
    const { reference, amount } = z
      .object({ reference: ref, amount: money })
      .strict()
      .parse(req.body);
    const result = await atomic(db, async (tx) => {
      const rent = requireRecord(
        await tx.rentSchedule.findFirst({
          where: {
            id: rentId,
            lease: { unit: { property: ownerProperty(u) } },
          },
          include: { lease: { select: { currency: true, status: true } } },
        }),
      );
      ensure(rent.amount.equals(amount), "PAYMENT_AMOUNT_MISMATCH", 400);
      const existing = await tx.payment.findUnique({
        where: {
          provider_reference: { provider: "manual-sandbox", reference },
        },
      });
      if (existing) {
        ensure(
          existing.rentScheduleId === rentId &&
            existing.amount.equals(amount) &&
            existing.status === "SUCCEEDED",
          "PAYMENT_REFERENCE_CONFLICT",
        );
        return { payment: existing, replay: true };
      }
      ensure(
        ["ACTIVE", "ENDED"].includes(rent.lease.status) &&
          ["PENDING", "OVERDUE"].includes(rent.status),
        "RENT_NOT_PAYABLE",
      );
      await tx.rentSchedule.update({
        where: { id: rentId, status: { in: ["PENDING", "OVERDUE"] } },
        data: { status: "PAID" },
      });
      const payment = await tx.payment.create({
        data: {
          rentScheduleId: rentId,
          provider: "manual-sandbox",
          reference,
          amount: rent.amount,
          currency: rent.lease.currency,
          status: "SUCCEEDED",
        },
      });
      return { payment, replay: false };
    });
    res.status(result.replay ? 200 : 201).json(result.payment);
  });

  r.get("/deposits", async (req, res) => {
    res.json(
      await db.deposit.findMany({
        where: { lease: leaseRead(actor(res)) },
        include: {
          lease: {
            select: {
              currency: true,
              status: true,
              unit: { select: unitSummary },
            },
          },
        },
        orderBy: { id: "asc" },
        ...pagination(req.query),
      }),
    );
  });
  r.patch("/deposits/:id/status", async (req, res) => {
    const u = actor(res);
    role(u, "OWNER");
    const id = uuid.parse(req.params.id);
    const { status } = z
      .object({ status: z.enum(["HELD", "REFUNDED", "FORFEITED"]) })
      .strict()
      .parse(req.body);
    res.json(
      await atomic(db, async (tx) => {
        const d = requireRecord(
          await tx.deposit.findFirst({
            where: { id, lease: { unit: { property: ownerProperty(u) } } },
            include: { lease: { select: { status: true } } },
          }),
        );
        ensure(
          status === "HELD"
            ? d.status === "PENDING" && d.lease.status === "SIGNED"
            : d.status === "HELD" &&
                ["ENDED", "CANCELLED"].includes(d.lease.status),
          "INVALID_DEPOSIT_TRANSITION",
        );
        if (status === "FORFEITED")
          ensure(
            !d.amount.isZero() && d.lease.status === "ENDED",
            "INVALID_DEPOSIT_TRANSITION",
          );
        return tx.deposit.update({
          where: { id, status: d.status },
          data: { status },
        });
      }),
    );
  });

  r.get("/maintenance", async (req, res) => {
    res.json(
      await db.maintenanceRequest.findMany({
        where: maintenanceRead(actor(res)),
        include: {
          unit: { select: unitSummary },
          requester: { select: personSummary },
          assignee: { select: personSummary },
        },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        ...pagination(req.query),
      }),
    );
  });
  r.post("/maintenance", async (req, res) => {
    const u = actor(res);
    role(u, "OWNER", "PROSPECT", "TENANT");
    const d = z
      .object({ unitId: uuid, title, description: text })
      .strict()
      .parse(req.body);
    res.status(201).json(
      await atomic(db, async (tx) => {
        let leaseId: string | undefined;
        if (u.role === "OWNER")
          requireRecord(
            await tx.unit.findFirst({
              where: { id: d.unitId, property: ownerProperty(u) },
            }),
          );
        else {
          const t = nowDay();
          leaseId = requireRecord(
            await tx.lease.findFirst({
              where: {
                unitId: d.unitId,
                tenantId: u.id,
                status: "ACTIVE",
                startsOn: { lte: t },
                endsOn: { gt: t },
              },
              select: { id: true },
            }),
          ).id;
        }
        return tx.maintenanceRequest.create({
          data: { ...d, leaseId, requesterId: u.id },
        });
      }),
    );
  });
  r.post("/maintenance/:id/assign", async (req, res) => {
    const u = actor(res);
    role(u, "OWNER");
    const id = uuid.parse(req.params.id);
    const { managerId } = z
      .object({ managerId: uuid })
      .strict()
      .parse(req.body);
    res.json(
      await atomic(db, async (tx) => {
        const m = requireRecord(
          await tx.maintenanceRequest.findFirst({
            where: { id, unit: { property: ownerProperty(u) } },
            include: { unit: { select: { propertyId: true } } },
          }),
        );
        ensure(
          ["OPEN", "ASSIGNED", "IN_PROGRESS"].includes(m.status),
          "MAINTENANCE_NOT_ASSIGNABLE",
        );
        requireRecord(
          await tx.propertyFacility.findFirst({
            where: {
              propertyId: m.unit.propertyId,
              managerId,
              manager: { role: "FACILITY" },
            },
          }),
        );
        return tx.maintenanceRequest.update({
          where: { id, status: m.status, assigneeId: m.assigneeId },
          data: { status: "ASSIGNED", assigneeId: managerId },
        });
      }),
    );
  });
  r.patch("/maintenance/:id/status", async (req, res) => {
    const u = actor(res);
    role(u, "OWNER", "FACILITY", "TENANT", "PROSPECT");
    const id = uuid.parse(req.params.id);
    const { status, cost } = z
      .object({
        status: z.enum(["IN_PROGRESS", "RESOLVED", "CLOSED"]),
        cost: decimal.optional(),
      })
      .strict()
      .parse(req.body);
    ensure(
      cost === undefined || status === "RESOLVED",
      "COST_ONLY_ON_RESOLUTION",
      400,
    );
    res.json(
      await atomic(db, async (tx) => {
        const m = requireRecord(
          await tx.maintenanceRequest.findFirst({
            where: {
              id,
              AND: [
                maintenanceRead(u),
                ...(u.role === "FACILITY" ? [{ assigneeId: u.id }] : []),
              ],
            },
          }),
        );
        const allowed =
          status === "IN_PROGRESS"
            ? m.status === "ASSIGNED" && ["OWNER", "FACILITY"].includes(u.role)
            : status === "RESOLVED"
              ? m.status === "IN_PROGRESS" &&
                ["OWNER", "FACILITY"].includes(u.role)
              : m.status === "RESOLVED" &&
                (u.role === "OWNER" || m.requesterId === u.id);
        ensure(allowed, "INVALID_MAINTENANCE_TRANSITION");
        return tx.maintenanceRequest.update({
          where: { id, status: m.status, assigneeId: m.assigneeId },
          data: { status, ...(cost === undefined ? {} : { cost }) },
        });
      }),
    );
  });
  return r;
}
