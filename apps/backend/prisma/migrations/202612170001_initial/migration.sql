BEGIN;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'OWNER', 'BROKER', 'PROSPECT', 'TENANT', 'FACILITY');

-- CreateEnum
CREATE TYPE "UnitStatus" AS ENUM ('AVAILABLE', 'OFFLINE');

-- CreateEnum
CREATE TYPE "ListingStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "LeaseStatus" AS ENUM ('DRAFT', 'SIGNED', 'ACTIVE', 'ENDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RentStatus" AS ENUM ('PENDING', 'PAID', 'OVERDUE', 'VOID');

-- CreateEnum
CREATE TYPE "DepositStatus" AS ENUM ('PENDING', 'HELD', 'REFUNDED', 'FORFEITED');

-- CreateEnum
CREATE TYPE "MaintenanceStatus" AS ENUM ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "InquiryStatus" AS ENUM ('OPEN', 'CONTACTED', 'CLOSED');

-- CreateEnum
CREATE TYPE "VisitStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "passwordHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Property" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "postalCode" TEXT NOT NULL,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "valuation" DECIMAL(14,2),
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Property_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyBroker" (
    "propertyId" UUID NOT NULL,
    "brokerId" UUID NOT NULL,

    CONSTRAINT "PropertyBroker_pkey" PRIMARY KEY ("propertyId","brokerId")
);

-- CreateTable
CREATE TABLE "PropertyFacility" (
    "propertyId" UUID NOT NULL,
    "managerId" UUID NOT NULL,

    CONSTRAINT "PropertyFacility_pkey" PRIMARY KEY ("propertyId","managerId")
);

-- CreateTable
CREATE TABLE "Unit" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "bedrooms" INTEGER NOT NULL,
    "areaSqFt" INTEGER NOT NULL,
    "askingRent" DECIMAL(12,2) NOT NULL,
    "status" "UnitStatus" NOT NULL DEFAULT 'AVAILABLE',

    CONSTRAINT "Unit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Listing" (
    "id" UUID NOT NULL,
    "unitId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "monthlyRent" DECIMAL(12,2) NOT NULL,
    "status" "ListingStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "Listing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListingRevision" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inquiry" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "prospectId" UUID NOT NULL,
    "message" TEXT NOT NULL,
    "status" "InquiryStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Inquiry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteVisit" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "prospectId" UUID NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "status" "VisitStatus" NOT NULL DEFAULT 'SCHEDULED',

    CONSTRAINT "SiteVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RentalApplication" (
    "id" UUID NOT NULL,
    "unitId" UUID NOT NULL,
    "applicantId" UUID NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'SUBMITTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "RentalApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lease" (
    "id" UUID NOT NULL,
    "unitId" UUID NOT NULL,
    "tenantId" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "monthlyRent" DECIMAL(12,2) NOT NULL,
    "status" "LeaseStatus" NOT NULL DEFAULT 'DRAFT',
    "signedAt" TIMESTAMP(3),
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',

    CONSTRAINT "Lease_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Occupant" (
    "id" UUID NOT NULL,
    "leaseId" UUID NOT NULL,
    "userId" UUID NOT NULL,

    CONSTRAINT "Occupant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RentSchedule" (
    "id" UUID NOT NULL,
    "leaseId" UUID NOT NULL,
    "dueOn" DATE NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "status" "RentStatus" NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "RentSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deposit" (
    "id" UUID NOT NULL,
    "leaseId" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "status" "DepositStatus" NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "Deposit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" UUID NOT NULL,
    "rentScheduleId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaintenanceRequest" (
    "id" UUID NOT NULL,
    "unitId" UUID NOT NULL,
    "leaseId" UUID,
    "requesterId" UUID NOT NULL,
    "assigneeId" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "cost" DECIMAL(12,2),
    "status" "MaintenanceStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MaintenanceRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" UUID NOT NULL,
    "leaseId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "storageKey" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Property_slug_key" ON "Property"("slug");

-- CreateIndex
CREATE INDEX "Property_ownerId_idx" ON "Property"("ownerId");

-- CreateIndex
CREATE INDEX "Property_city_state_idx" ON "Property"("city", "state");

-- CreateIndex
CREATE INDEX "PropertyBroker_brokerId_idx" ON "PropertyBroker"("brokerId");

-- CreateIndex
CREATE INDEX "PropertyFacility_managerId_idx" ON "PropertyFacility"("managerId");

-- CreateIndex
CREATE UNIQUE INDEX "Unit_propertyId_code_key" ON "Unit"("propertyId", "code");

-- CreateIndex
CREATE INDEX "Listing_unitId_status_idx" ON "Listing"("unitId", "status");

-- CreateIndex
CREATE INDEX "Listing_status_monthlyRent_idx" ON "Listing"("status", "monthlyRent");

-- CreateIndex
CREATE UNIQUE INDEX "ListingRevision_listingId_version_key" ON "ListingRevision"("listingId", "version");

-- CreateIndex
CREATE INDEX "Inquiry_listingId_status_idx" ON "Inquiry"("listingId", "status");

-- CreateIndex
CREATE INDEX "Inquiry_prospectId_idx" ON "Inquiry"("prospectId");

-- CreateIndex
CREATE INDEX "SiteVisit_listingId_scheduledAt_idx" ON "SiteVisit"("listingId", "scheduledAt");

-- CreateIndex
CREATE INDEX "SiteVisit_prospectId_idx" ON "SiteVisit"("prospectId");

-- CreateIndex
CREATE INDEX "RentalApplication_unitId_status_idx" ON "RentalApplication"("unitId", "status");

-- CreateIndex
CREATE INDEX "RentalApplication_applicantId_idx" ON "RentalApplication"("applicantId");

-- CreateIndex
CREATE UNIQUE INDEX "RentalApplication_id_unitId_applicantId_key" ON "RentalApplication"("id", "unitId", "applicantId");

-- CreateIndex
CREATE UNIQUE INDEX "Lease_applicationId_key" ON "Lease"("applicationId");

-- CreateIndex
CREATE INDEX "Lease_unitId_status_startsOn_endsOn_idx" ON "Lease"("unitId", "status", "startsOn", "endsOn");

-- CreateIndex
CREATE INDEX "Lease_tenantId_status_idx" ON "Lease"("tenantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Lease_applicationId_unitId_tenantId_key" ON "Lease"("applicationId", "unitId", "tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Lease_id_unitId_key" ON "Lease"("id", "unitId");

-- CreateIndex
CREATE INDEX "Occupant_userId_idx" ON "Occupant"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Occupant_leaseId_userId_key" ON "Occupant"("leaseId", "userId");

-- CreateIndex
CREATE INDEX "RentSchedule_status_dueOn_idx" ON "RentSchedule"("status", "dueOn");

-- CreateIndex
CREATE UNIQUE INDEX "RentSchedule_leaseId_dueOn_key" ON "RentSchedule"("leaseId", "dueOn");

-- CreateIndex
CREATE UNIQUE INDEX "Deposit_leaseId_key" ON "Deposit"("leaseId");

-- CreateIndex
CREATE INDEX "Payment_rentScheduleId_idx" ON "Payment"("rentScheduleId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_provider_reference_key" ON "Payment"("provider", "reference");

-- CreateIndex
CREATE INDEX "MaintenanceRequest_unitId_status_idx" ON "MaintenanceRequest"("unitId", "status");

-- CreateIndex
CREATE INDEX "MaintenanceRequest_assigneeId_status_idx" ON "MaintenanceRequest"("assigneeId", "status");

-- CreateIndex
CREATE INDEX "MaintenanceRequest_requesterId_idx" ON "MaintenanceRequest"("requesterId");

-- CreateIndex
CREATE UNIQUE INDEX "Document_storageKey_key" ON "Document"("storageKey");

-- CreateIndex
CREATE INDEX "Document_leaseId_idx" ON "Document"("leaseId");

-- CreateIndex
CREATE INDEX "Document_ownerId_idx" ON "Document"("ownerId");

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyBroker" ADD CONSTRAINT "PropertyBroker_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyBroker" ADD CONSTRAINT "PropertyBroker_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyFacility" ADD CONSTRAINT "PropertyFacility_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyFacility" ADD CONSTRAINT "PropertyFacility_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Unit" ADD CONSTRAINT "Unit_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingRevision" ADD CONSTRAINT "ListingRevision_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inquiry" ADD CONSTRAINT "Inquiry_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inquiry" ADD CONSTRAINT "Inquiry_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiteVisit" ADD CONSTRAINT "SiteVisit_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiteVisit" ADD CONSTRAINT "SiteVisit_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalApplication" ADD CONSTRAINT "RentalApplication_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalApplication" ADD CONSTRAINT "RentalApplication_applicantId_fkey" FOREIGN KEY ("applicantId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lease" ADD CONSTRAINT "Lease_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lease" ADD CONSTRAINT "Lease_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lease" ADD CONSTRAINT "lease_application_identity_fk" FOREIGN KEY ("applicationId", "unitId", "tenantId") REFERENCES "RentalApplication"("id", "unitId", "applicantId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Occupant" ADD CONSTRAINT "Occupant_leaseId_fkey" FOREIGN KEY ("leaseId") REFERENCES "Lease"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Occupant" ADD CONSTRAINT "Occupant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentSchedule" ADD CONSTRAINT "RentSchedule_leaseId_fkey" FOREIGN KEY ("leaseId") REFERENCES "Lease"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deposit" ADD CONSTRAINT "Deposit_leaseId_fkey" FOREIGN KEY ("leaseId") REFERENCES "Lease"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_rentScheduleId_fkey" FOREIGN KEY ("rentScheduleId") REFERENCES "RentSchedule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "MaintenanceRequest_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "maintenance_lease_unit_fk" FOREIGN KEY ("leaseId", "unitId") REFERENCES "Lease"("id", "unitId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "MaintenanceRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "MaintenanceRequest_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_leaseId_fkey" FOREIGN KEY ("leaseId") REFERENCES "Lease"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- PostgreSQL-native invariants that Prisma cannot express.
-- End dates are exclusive, so a new lease can start on an old lease's end date.
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Property"
  ADD CONSTRAINT property_coordinates_ck CHECK (
    ("latitude" IS NULL AND "longitude" IS NULL) OR
    ("latitude" IS NOT NULL AND "longitude" IS NOT NULL AND
     "latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180)
  ),
  ADD CONSTRAINT property_valuation_ck CHECK ("valuation" IS NULL OR "valuation" >= 0),
  ADD CONSTRAINT property_currency_ck CHECK ("currency" ~ '^[A-Z]{3}$');

ALTER TABLE "Unit"
  ADD CONSTRAINT unit_bedrooms_ck CHECK ("bedrooms" >= 0),
  ADD CONSTRAINT unit_area_ck CHECK ("areaSqFt" > 0),
  ADD CONSTRAINT unit_rent_ck CHECK ("askingRent" > 0);

ALTER TABLE "Listing"
  ADD CONSTRAINT listing_rent_ck CHECK ("monthlyRent" > 0),
  ADD CONSTRAINT listing_published_ck CHECK ("status" <> 'PUBLISHED' OR "publishedAt" IS NOT NULL);

ALTER TABLE "ListingRevision"
  ADD CONSTRAINT listing_revision_version_ck CHECK ("version" > 0);

CREATE UNIQUE INDEX listing_one_published_per_unit
  ON "Listing" ("unitId") WHERE "status" = 'PUBLISHED';

CREATE UNIQUE INDEX application_one_open_per_prospect_unit
  ON "RentalApplication" ("unitId", "applicantId")
  WHERE "status" IN ('SUBMITTED', 'APPROVED');

ALTER TABLE "Lease"
  ADD CONSTRAINT lease_dates_ck CHECK ("startsOn" < "endsOn"),
  ADD CONSTRAINT lease_rent_ck CHECK ("monthlyRent" > 0),
  ADD CONSTRAINT lease_currency_ck CHECK ("currency" ~ '^[A-Z]{3}$'),
  ADD CONSTRAINT lease_signed_ck CHECK ("status" NOT IN ('ACTIVE', 'SIGNED') OR "signedAt" IS NOT NULL),
  ADD CONSTRAINT active_lease_no_overlap
    EXCLUDE USING gist (
      "unitId" WITH =,
      daterange("startsOn", "endsOn", '[)') WITH &&
    ) WHERE ("status" = 'ACTIVE');

-- Lock an application's row when signing/activating its lease to coordinate
-- concurrent approval changes. Detailed e-sign workflow belongs to Phase 4/6.
CREATE FUNCTION require_approved_lease_application() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE approval "ApplicationStatus";
BEGIN
  IF NEW."status" IN ('SIGNED', 'ACTIVE') THEN
    SELECT "status" INTO approval FROM "RentalApplication"
      WHERE "id" = NEW."applicationId" FOR UPDATE;
    IF approval IS DISTINCT FROM 'APPROVED'::"ApplicationStatus" THEN
      RAISE EXCEPTION 'Lease requires approved application' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER lease_requires_approval
BEFORE INSERT OR UPDATE ON "Lease"
FOR EACH ROW EXECUTE FUNCTION require_approved_lease_application();

CREATE FUNCTION protect_approved_application() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" = 'APPROVED' AND NEW."status" <> 'APPROVED'
     AND EXISTS (SELECT 1 FROM "Lease"
                 WHERE "applicationId" = OLD."id"
                   AND "status" IN ('SIGNED', 'ACTIVE')) THEN
    RAISE EXCEPTION 'Cannot revoke application approval for signed or active lease' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER application_protect_approval
BEFORE UPDATE OF "status" ON "RentalApplication"
FOR EACH ROW EXECUTE FUNCTION protect_approved_application();

ALTER TABLE "RentSchedule"
  ADD CONSTRAINT rent_amount_ck CHECK ("amount" > 0);
ALTER TABLE "Deposit"
  ADD CONSTRAINT deposit_amount_ck CHECK ("amount" >= 0);
ALTER TABLE "Payment"
  ADD CONSTRAINT payment_amount_ck CHECK ("amount" > 0),
  ADD CONSTRAINT payment_currency_ck CHECK ("currency" ~ '^[A-Z]{3}$');
ALTER TABLE "MaintenanceRequest"
  ADD CONSTRAINT maintenance_cost_ck CHECK ("cost" IS NULL OR "cost" >= 0);
COMMIT;
