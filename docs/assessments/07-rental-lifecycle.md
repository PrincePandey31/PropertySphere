# Assessment 07 | Rental lifecycle engine

This implementation covers inquiry handling, visit scheduling, application conversion and decisions, explicit sandbox lease acceptance, activation, renewals, rent installments, overdue tracking, deposit bookkeeping and maintenance assignment through scoped authenticated APIs.

## Demonstration evidence

1. Install Phase 3 over Phase 2 and run scripts/test-phase3.ps1. Preserve the transcript in evidence.
2. Demonstrate the applicant-to-tenant journey using docs/phase3.md and scripts/verify-phase3.ps1.
3. Explain how a draft and signed lease differ from an active lease. The applicant must accept the terms, the owner must record any required deposit, and activation checks the unit and application.
4. Explain the PostgreSQL GiST exclusion constraint. It prevents overlapping active lease date ranges even when competing requests reach the database concurrently.
5. Show the concurrent activation integration test and verify that the losing transaction produces no rent or occupant rows.
6. Show calendar calculations, payment reference replay, renewal acceptance, and authorized maintenance transitions.
7. Show that forbidden roles and cross-owner or cross-tenant requests fail.

Tests run with generated synthetic fixtures. Never run this educational system with real contracts or payment information. Actual external e-signature, payment gateway and automated worker integrations belong to Phase 5. Graphical workflows arrive in Phase 4.
