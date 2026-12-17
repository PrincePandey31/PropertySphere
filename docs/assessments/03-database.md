# Assessment 03 · Property relational database

## Evidence to demonstrate

1. Run setup-phase1.ps1 to apply the versioned migration and seed.
2. Run test-phase1.ps1 and preserve its transcript from the evidence directory.
3. Explain the owner/property/unit/listing relationships, lease application composite key, occupant, schedules, deposits and maintenance history using docs/database.md.
4. Demonstrate invalid rent, duplicate applications and overlapping active lease rejection by running npm run test:db.
5. Explain why database constraints protect concurrent requests and why application approval alone does not activate a tenancy.

The schema and database tests implement the Phase 1 portion of this assessment. Later phases add business workflows and enrollment.
