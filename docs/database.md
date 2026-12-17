# Database design

```mermaid
erDiagram
    User ||--o{ Property : owns
    Property ||--o{ Unit : contains
    Property ||--o{ PropertyBroker : assigns
    Property ||--o{ PropertyFacility : assigns
    Unit ||--o{ Listing : advertised
    Listing ||--o{ ListingRevision : versions
    Listing ||--o{ Inquiry : receives
    Listing ||--o{ SiteVisit : schedules
    Unit ||--o{ RentalApplication : receives
    User ||--o{ RentalApplication : applies
    RentalApplication ||--o| Lease : converts
    Unit ||--o{ Lease : occupancy
    User ||--o{ Lease : tenant
    Lease ||--o{ Occupant : houses
    Lease ||--o{ RentSchedule : schedules
    Lease ||--o| Deposit : secures
    RentSchedule ||--o{ Payment : settles
    Unit ||--o{ MaintenanceRequest : requires
    Lease ||--o{ Document : records
```

Prisma schema is the typed ORM model. The SQL migration contains constraints outside Prisma's expressiveness and must remain intact. Use migration files, never prisma db push, to evolve shared environments.

- UUID primary keys and foreign keys use restrictive deletion to prevent orphaned history.
- Composite lease-to-application foreign key enforces matching applicant and unit.
- Composite maintenance-to-lease foreign key enforces the matching unit for leased repairs.
- Amounts use numeric/Decimal; lease boundaries use PostgreSQL DATE, including the start and excluding the end.
- A GiST exclusion constraint on the unit and lease daterange prevents conflicting ACTIVE leases under concurrent transactions. Back-to-back leases are permitted.
- Lease sign-off requires a signedAt marker and an APPROVED application. An application cannot lose approval while its associated lease is signed or active. The signedAt marker will later be written only by the controlled contract workflow.
- Partial indexes enforce one published listing per unit and one open (submitted or approved) application per prospect/unit. A later lifecycle migration must define terminal archival for approved applications when historical leases end.
- Payment provider/reference is unique to prevent duplicate persisted events. Full payment state transition and reconciliation rules come later.
- Numeric checks reject invalid coordinates, rent, area, deposit and maintenance costs.
- User role is stored; resource-level and role checks will be added at the API boundary in Phase 2. User.passwordHash is intentionally nullable until account enrollment.
- PostgreSQL migrations need btree_gist. The development database user created by the PostgreSQL container can install the extension.
- Seed uses an atomic transaction and avoids overwriting existing demo rows. Rerun only on development or CI databases.

For migrations, create a new reviewed SQL migration and preserve the custom constraints and triggers. Test migration from an empty database and a copy of the previous schema; do not rewrite applied migrations. Avoid cascading deletes or schema reset on existing data.

## Phase 3 migration notes

- ApplicationStatus.CLOSED preserves historical applications while releasing the partial-index slot after an ended or cancelled lease.
- RentalApplication.sourceInquiryId optionally references the converted inquiry and is unique. Conversion verifies the applicant and listing and closes the inquiry atomically.
- LeaseRenewal stores the previous exclusive end date, offered new end date, accepted timestamp, and status. A partial unique index limits each lease to one open offer.
- An additional partial unique index prevents duplicate scheduled visits for the same listing, prospect and timestamp.
- Lifecycle transactions use serializable isolation with bounded retries on write conflicts alongside the existing lease exclusion constraint.
- The original two migrations remain byte-for-byte unchanged. The new migration adds the enum value in a separate migration before using it and closes applications associated with historic ended or cancelled leases.
