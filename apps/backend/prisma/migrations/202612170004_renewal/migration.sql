BEGIN;
ALTER TABLE "RentalApplication" ADD COLUMN "sourceInquiryId" UUID;
CREATE UNIQUE INDEX "RentalApplication_sourceInquiryId_key" ON "RentalApplication"("sourceInquiryId");
ALTER TABLE "RentalApplication" ADD CONSTRAINT "RentalApplication_sourceInquiryId_fkey" FOREIGN KEY ("sourceInquiryId") REFERENCES "Inquiry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TYPE "RenewalStatus" AS ENUM ('OFFERED', 'ACCEPTED', 'CANCELLED');
CREATE TABLE "LeaseRenewal" (
  "id" UUID PRIMARY KEY,
  "leaseId" UUID NOT NULL REFERENCES "Lease"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "previousEnd" DATE NOT NULL,
  "newEnd" DATE NOT NULL,
  "status" "RenewalStatus" NOT NULL DEFAULT 'OFFERED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "acceptedAt" TIMESTAMP(3),
  CONSTRAINT renewal_dates_ck CHECK ("previousEnd" < "newEnd"),
  CONSTRAINT renewal_acceptance_ck CHECK ("status" <> 'ACCEPTED' OR "acceptedAt" IS NOT NULL)
);
CREATE INDEX "LeaseRenewal_leaseId_idx" ON "LeaseRenewal"("leaseId");
CREATE UNIQUE INDEX renewal_one_open_per_lease ON "LeaseRenewal"("leaseId") WHERE "status" = 'OFFERED';
CREATE UNIQUE INDEX visit_one_scheduled_per_prospect_slot ON "SiteVisit"("listingId", "prospectId", "scheduledAt") WHERE "status" = 'SCHEDULED';

-- Release the open-application uniqueness slot for historical leases.
UPDATE "RentalApplication" a SET "status" = 'CLOSED'
FROM "Lease" l WHERE l."applicationId" = a."id"
  AND l."status" IN ('ENDED','CANCELLED') AND a."status" = 'APPROVED';
COMMIT;
