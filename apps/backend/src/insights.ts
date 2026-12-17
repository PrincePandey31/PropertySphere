import { Router } from "express";
import { PrismaClient, Prisma } from "@prisma/client";
import { z } from "zod";
import { DomainError, ensure } from "./lifecycle-rules.js";
async function compute(path: string, body: unknown) {
  try {
    const r = await fetch(
      (process.env.ANALYTICS_URL || "http://127.0.0.1:8286") + path,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(4000),
      },
    );
    if (!r.ok) throw Error();
    return await r.json();
  } catch {
    throw new DomainError(503, "ANALYTICS_UNAVAILABLE");
  }
}
export function insights(db: PrismaClient) {
  const r = Router();
  r.get("/search", async (req, res) => {
    const f = z
      .object({
        city: z.string().trim().max(80).optional(),
        max: z.coerce.number().positive().optional(),
        beds: z.coerce.number().int().min(0).max(100).optional(),
        lat: z.coerce.number().min(-90).max(90).optional(),
        lon: z.coerce.number().min(-180).max(180).optional(),
        radius: z.coerce.number().positive().max(20000).optional(),
        page: z.coerce.number().int().min(1).max(10000).default(1),
      })
      .strict()
      .parse(req.query);
    ensure(
      (f.lat === undefined) === (f.lon === undefined) &&
        (!f.radius || f.lat !== undefined),
      "CHECK_COORDINATES",
      400,
    );
    const today = new Date();
    const rows = await db.listing.findMany({
      where: {
        status: "PUBLISHED",
        monthlyRent: { lte: f.max },
        unit: {
          status: "AVAILABLE",
          bedrooms: { gte: f.beds },
          property: { city: { contains: f.city, mode: "insensitive" } },
          leases: {
            none: {
              status: "ACTIVE",
              startsOn: { lte: today },
              endsOn: { gt: today },
            },
          },
        },
      },
      select: {
        id: true,
        title: true,
        description: true,
        monthlyRent: true,
        unit: {
          select: {
            id: true,
            bedrooms: true,
            areaSqFt: true,
            property: {
              select: {
                name: true,
                city: true,
                latitude: true,
                longitude: true,
              },
            },
          },
        },
      },
      take: 2001,
    });
    ensure(rows.length <= 2000, "NARROW_SEARCH", 400);
    const data = await compute("/search", {
      center: f.lat === undefined ? null : { lat: f.lat, lon: f.lon },
      radius: f.radius,
      homes: rows.map((h) => {
        const p = h.unit.property;
        return {
          id: h.id,
          area: h.unit.areaSqFt,
          rent: h.monthlyRent,
          point:
            p.latitude === null
              ? null
              : { lat: Number(p.latitude), lon: Number(p.longitude) },
        };
      }),
    });
    const index = new Map(rows.map((x) => [x.id, x]));
    res.json({
      ...data,
      total: data.results.length,
      results: data.results
        .slice((f.page - 1) * 12, f.page * 12)
        .map((hit: { id: string; km: number }) => ({
          ...index.get(hit.id),
          km: hit.km,
        })),
    });
  });
  r.get("/analytics", async (_, res) => {
    ensure(
      ["ADMIN", "OWNER"].includes(res.locals.session.user.role),
      "FORBIDDEN",
      403,
    );
    const property: Prisma.PropertyWhereInput = res.locals.scope,
      unit = { property },
      t = new Date();
    const [units, active, arrears, maintenance, values] = await db.$transaction(
      [
        db.unit.count({ where: { property } }),
        db.lease.aggregate({
          where: {
            unit,
            status: "ACTIVE",
            startsOn: { lte: t },
            endsOn: { gt: t },
          },
          _count: true,
          _sum: { monthlyRent: true },
        }),
        db.rentSchedule.aggregate({
          where: {
            lease: { unit },
            status: { in: ["PENDING", "OVERDUE"] },
            dueOn: { lt: new Date(t.toISOString().slice(0, 10)) },
          },
          _sum: { amount: true },
        }),
        db.maintenanceRequest.aggregate({
          where: { unit },
          _sum: { cost: true },
        }),
        db.property.aggregate({
          where: property,
          _count: { _all: true, valuation: true },
          _sum: { valuation: true },
        }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
    res.json(
      await compute("/analytics", {
        units,
        occupied: active._count,
        monthly: active._sum.monthlyRent ?? 0,
        maintenance: maintenance._sum.cost ?? 0,
        arrears: arrears._sum.amount ?? 0,
        valuation:
          values._count._all === values._count.valuation
            ? values._sum.valuation
            : null,
      }),
    );
  });
  r.get("/inventory", async (req, res) => {
    ensure(
      ["ADMIN", "OWNER", "BROKER"].includes(res.locals.session.user.role),
      "FORBIDDEN",
      403,
    );
    const page = z.coerce
      .number()
      .int()
      .positive()
      .max(10000)
      .parse(req.query.page ?? 1);
    res.json(
      await db.listing.findMany({
        where: { unit: { property: res.locals.scope } },
        orderBy: { id: "asc" },
        take: 20,
        skip: (page - 1) * 20,
        include: {
          unit: {
            select: { code: true, property: { select: { name: true } } },
          },
        },
      }),
    );
  });
  return r;
}
