import "../src/env.js";
import { PrismaClient, Role } from "@prisma/client";
import { it, expect, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { hash, token } from "../src/security.js";
const db = new PrismaClient();
afterAll(() => db.$disconnect());
it("isolates property, session and document access across six roles", async () => {
  const rollback = new Error("rollback");
  try {
    await db.$transaction(
      async (tx) => {
        const app = createApp(
          { database: async () => true, redis: async () => true },
          new Proxy(tx, {
            get(target, k) {
              return k === "$transaction"
                ? async (fn: any) => fn(tx)
                : Reflect.get(target, k);
            },
          }) as unknown as PrismaClient,
        );
        const api = request(app),
          password = token(),
          passwordHash = await hash(password);
        async function login(role: Role) {
          const email = token() + "@example.org";
          const { id } = await tx.user.create({
            data: { role, email, displayName: "Test", passwordHash },
          });
          const result = await api
            .post("/api/v1/auth/login")
            .send({ email, password })
            .expect(200);
          return {
            id,
            auth: { Authorization: "Bearer " + result.body.accessToken },
          };
        }
        const owner = await login("OWNER"),
          other = await login("OWNER"),
          broker = await login("BROKER"),
          manager = await login("FACILITY"),
          tenant = await login("TENANT"),
          prospect = await login("PROSPECT"),
          admin = await login("ADMIN");
        const path = "/api/v1/properties";
        await api.get(path).expect(401);
        await api.post(path).set(prospect.auth).send({}).expect(403);
        await api
          .post(path)
          .set(owner.auth)
          .send({ ownerId: other.id })
          .expect(400);
        const property = (
          await api
            .post(path)
            .set(owner.auth)
            .send({
              name: "Home",
              city: "Indore",
              state: "MP",
              postalCode: "452001",
              address: "Demo",
              slug: token(),
            })
            .expect(201)
        ).body;
        const url = path + "/" + property.id;
        await api.get(url).set(other.auth).expect(404);
        await api.get(url).set(broker.auth).expect(404);
        await tx.propertyBroker.create({
          data: { brokerId: broker.id, propertyId: property.id },
        });
        await tx.propertyFacility.create({
          data: { managerId: manager.id, propertyId: property.id },
        });
        for (const u of [broker, manager, admin])
          await api.get(url).set(u.auth).expect(200);
        const unit = (
          await api
            .post(url + "/units")
            .set(owner.auth)
            .send({
              code: "101",
              bedrooms: 2,
              areaSqFt: 800,
              askingRent: 12000,
            })
            .expect(201)
        ).body;
        const unitPath = "/api/v1/units/" + unit.id;
        await api
          .patch(unitPath)
          .set(other.auth)
          .send({ askingRent: 1 })
          .expect(404);
        const data = {
          title: "Demo",
          description: "Demo",
          monthlyRent: 12000,
          status: "PUBLISHED",
        };
        const row = (
          await api
            .post(unitPath + "/listings")
            .set(owner.auth)
            .send(data)
            .expect(201)
        ).body;
        await api
          .put("/api/v1/listings/" + row.id)
          .set(owner.auth)
          .send({ ...data, status: "ARCHIVED" })
          .expect(200);
        expect(
          await tx.listingRevision.count({ where: { listingId: row.id } }),
        ).toBe(2);
        const a = await tx.rentalApplication.create({
          data: { unitId: unit.id, applicantId: tenant.id, status: "APPROVED" },
        });
        const lease = await tx.lease.create({
          data: {
            unitId: unit.id,
            tenantId: tenant.id,
            applicationId: a.id,
            status: "ACTIVE",
            signedAt: new Date(),
            startsOn: new Date("2020-01-01"),
            endsOn: new Date("2099-01-01"),
            monthlyRent: 12000,
          },
        });
        const doc = await tx.document.create({
          data: {
            leaseId: lease.id,
            ownerId: owner.id,
            storageKey: token(),
            contentType: "application/pdf",
          },
        });
        const docPath = "/api/v1/documents/" + doc.id;
        for (const u of [tenant, owner, admin])
          expect(
            (await api.get(docPath).set(u.auth).expect(200)).body.storageKey,
          ).toBeUndefined();
        for (const u of [
          other,
          broker,
          manager,
          prospect,
          await login("TENANT"),
        ])
          await api.get(docPath).set(u.auth).expect(404);
        const auth = "/api/v1/auth/";
        const fresh = (
          await api
            .post(auth + "refresh")
            .set(tenant.auth)
            .expect(200)
        ).body;
        await api
          .get(auth + "me")
          .set(tenant.auth)
          .expect(401);
        const header = { Authorization: "Bearer " + fresh.accessToken };
        await api
          .post(auth + "logout")
          .set(header)
          .expect(204);
        await api
          .get(auth + "me")
          .set(header)
          .expect(401);
        throw rollback;
      },
      { timeout: 30000 },
    );
  } catch (e) {
    if (e !== rollback) throw e;
  }
}, 35000);
