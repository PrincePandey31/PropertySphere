import { integrations } from "./integrations.js";
import { insights } from "./insights.js";
import { Router } from "express";
import { lifecycleRoutes } from "./lifecycle.js";
import { rateLimit } from "express-rate-limit";
import { PrismaClient, Prisma } from "@prisma/client";
import { z } from "zod";
import { digest, token, verify } from "./security.js";
const uuid = z.string().uuid();
const name = z.string().trim().min(1).max(120);
const money = z
  .number()
  .positive()
  .max(9999999999)
  .refine((n) => Number(n.toFixed(2)) === n);
const property = z
  .object({
    name,
    address: name,
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    valuation: z.number().positive().max(999999999999).optional(),
    city: name,
    state: name,
    postalCode: z.string().regex(/^\d{6}$/),
    slug: z
      .string()
      .max(80)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  })
  .strict();
const unit = z
  .object({
    code: name,
    bedrooms: z.number().int().min(0).max(100),
    areaSqFt: z.number().int().positive().max(10000000),
    askingRent: money,
    status: z.enum(["AVAILABLE", "OFFLINE"]).optional(),
  })
  .strict();
const listing = z
  .object({
    title: name,
    description: z.string().trim().min(1).max(3000),
    monthlyRent: money,
    status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]),
  })
  .strict();
const page = z
  .object({
    page: z.coerce.number().int().min(1).max(10000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
const identity = { id: true, email: true, role: true, displayName: true };
const expiry = () => new Date(Date.now() + 3600000);
export function routes(db: PrismaClient) {
  const r = Router();
  r.post(
    "/auth/login",
    rateLimit({
      windowMs: 60000,
      limit: 20,
      legacyHeaders: false,
      message: { error: { code: "RATE_LIMIT" } },
    }),
    async (req, res) => {
      const data = z
        .object({
          email: z.string().trim().email().max(254),
          password: z.string().min(1).max(128),
        })
        .strict()
        .parse(req.body);
      const u = await db.user.findUnique({
        where: { email: data.email.toLowerCase() },
        select: { ...identity, passwordHash: true },
      });
      const valid = await verify(data.password, u?.passwordHash);
      if (!u || !valid)
        return res.status(401).json({ error: { code: "INVALID_CREDENTIALS" } });
      const accessToken = token(),
        expires = expiry();
      await db.session.create({
        data: { userId: u.id, digest: digest(accessToken), expires },
      });
      const { passwordHash, ...user } = u;
      res.json({ accessToken, expires, user });
    },
  );
  r.use(async (req, res, next) => {
    const key = digest(
      /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization ?? "")?.[1] ??
        "",
    );
    const s = await db.session.findUnique({
      where: { digest: key },
      include: { user: { select: identity } },
    });
    if (!s || s.expires <= new Date())
      return res.status(401).json({ error: { code: "UNAUTHORIZED" } });
    res.locals.session = s;
    next();
  });
  r.get("/auth/me", (_, res) => res.json(res.locals.session.user));
  r.post("/auth/logout", async (_, res) => {
    await db.session.deleteMany({
      where: { digest: res.locals.session.digest },
    });
    res.sendStatus(204);
  });
  r.post("/auth/refresh", async (_, res) => {
    const accessToken = token(),
      expires = expiry();
    const result = await db.session.updateMany({
      where: { digest: res.locals.session.digest, expires: { gt: new Date() } },
      data: { digest: digest(accessToken), expires },
    });
    if (!result.count) return res.sendStatus(401);
    res.json({ accessToken, expires });
  });
  r.use((_, res, next) => {
    const { role, id } = res.locals.session.user;
    res.locals.scope =
      role === "ADMIN"
        ? {}
        : role === "OWNER"
          ? { ownerId: id }
          : role === "BROKER"
            ? { brokers: { some: { brokerId: id } } }
            : role === "FACILITY"
              ? { facility: { some: { managerId: id } } }
              : { id: { in: [] } };
    next();
  });
  r.get("/properties", async (req, res) => {
    const { page: p, limit } = page.parse(req.query);
    res.json(
      await db.property.findMany({
        where: res.locals.scope,
        orderBy: { id: "asc" },
        take: limit,
        skip: (p - 1) * limit,
        select: { id: true, name: true, city: true, slug: true },
      }),
    );
  });
  r.get("/properties/:id", async (req, res) => {
    const item = await db.property.findFirst({
      where: { AND: [res.locals.scope, { id: uuid.parse(req.params.id) }] },
      select: {
        id: true,
        name: true,
        address: true,
        city: true,
        state: true,
        postalCode: true,
      },
    });
    if (!item) return res.sendStatus(404);
    res.json(item);
  });
  r.get("/properties/:id/units", async (req, res) => {
    const { page: p, limit } = page.parse(req.query);
    res.json(
      await db.unit.findMany({
        where: {
          propertyId: uuid.parse(req.params.id),
          property: res.locals.scope,
        },
        take: limit,
        skip: (p - 1) * limit,
        orderBy: { id: "asc" },
      }),
    );
  });
  r.get("/listings", async (req, res) => {
    const { page: p, limit } = page.parse(req.query);
    const today = new Date();
    res.json(
      await db.listing.findMany({
        where: {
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
                select: { id: true, name: true, city: true, currency: true },
              },
            },
          },
        },
        take: limit,
        skip: (p - 1) * limit,
        orderBy: { id: "asc" },
      }),
    );
  });
  r.get("/documents/:id", async (req, res) => {
    const { role, id } = res.locals.session.user;
    const now = new Date();
    const scope: Prisma.DocumentWhereInput =
      role === "ADMIN"
        ? {}
        : role === "OWNER"
          ? { lease: { unit: { property: { ownerId: id } } } }
          : role === "TENANT"
            ? {
                lease: {
                  tenantId: id,
                  status: "ACTIVE",
                  startsOn: { lte: now },
                  endsOn: { gt: now },
                },
              }
            : { id: { in: [] } };
    const doc = await db.document.findFirst({
      where: { AND: [scope, { id: uuid.parse(req.params.id) }] },
      select: { id: true, contentType: true, createdAt: true },
    });
    if (!doc) return res.sendStatus(404);
    res.json(doc);
  });
  r.use(integrations(db));
  r.use(insights(db));
  r.use(lifecycleRoutes(db));
  r.use((_, res, next) =>
    res.locals.session.user.role === "OWNER" ? next() : res.sendStatus(403),
  );
  r.post("/properties", async (req, res) =>
    res.status(201).json(
      await db.property.create({
        data: {
          ...property
            .refine(
              (x) => (x.latitude === undefined) === (x.longitude === undefined),
            )
            .parse(req.body),
          ownerId: res.locals.session.user.id,
        },
      }),
    ),
  );
  r.patch("/properties/:id", async (req, res) =>
    res.json(
      await db.property.update({
        where: {
          id: uuid.parse(req.params.id),
          ownerId: res.locals.session.user.id,
        },
        data: property
          .partial()
          .refine(
            (x) => (x.latitude === undefined) === (x.longitude === undefined),
          )
          .parse(req.body),
      }),
    ),
  );
  r.post("/properties/:id/units", async (req, res) => {
    const data = unit.parse(req.body);
    res.status(201).json(
      await db.unit.create({
        data: {
          ...data,
          property: {
            connect: {
              id: uuid.parse(req.params.id),
              ownerId: res.locals.session.user.id,
            },
          },
        },
      }),
    );
  });
  r.patch("/units/:id", async (req, res) =>
    res.json(
      await db.unit.update({
        where: { id: uuid.parse(req.params.id), property: res.locals.scope },
        data: unit.partial().parse(req.body),
      }),
    ),
  );
  r.post("/units/:id/listings", async (req, res) => {
    const data = listing.parse(req.body);
    const result = await db.listing.create({
      data: {
        ...data,
        publishedAt: data.status === "PUBLISHED" ? new Date() : null,
        unit: {
          connect: {
            id: uuid.parse(req.params.id),
            property: res.locals.scope,
          },
        },
        revisions: { create: { version: 1, snapshot: data } },
      },
    });
    res.status(201).json(result);
  });
  r.put("/listings/:id", async (req, res) => {
    const data = listing.parse(req.body),
      id = uuid.parse(req.params.id);
    res.json(
      await db.$transaction(async (tx) => {
        const row = await tx.listing.update({
          where: { id, unit: { property: res.locals.scope } },
          data: {
            ...data,
            publishedAt: data.status === "PUBLISHED" ? new Date() : null,
          },
        });
        const last = await tx.listingRevision.findFirst({
          where: { listingId: id },
          orderBy: { version: "desc" },
        });
        await tx.listingRevision.create({
          data: {
            listingId: id,
            version: (last?.version ?? 0) + 1,
            snapshot: data,
          },
        });
        return row;
      }),
    );
  });
  return r;
}
