# Phase 2 of 6 | Authentication and property management

Apply the upgrade from the extracted folder with python install.py P:\PropertySphere. Stop the project's development terminals first. The installer checks edited files against the original package and accepts CRLF changes. It preserves .env and database volumes. Run scripts/setup-phase2.ps1 in the project. Each setup resets the six synthetic demo passwords to the value entered locally and revokes their sessions. Use only a development database. The original README below the Phase 2 note describes the earlier baseline.

Run scripts/test-phase1.ps1 for the expanded suite, then scripts/start-phase1.ps1 and scripts/verify-phase2.ps1. The frontend is a service monitor until Phase 4.

## API

Prefix every path with http://127.0.0.1:5286/api/v1. POST /auth/login accepts email and password as JSON. Send Authorization: Bearer ACCESS_TOKEN for all other calls. Use GET /auth/me, POST /auth/refresh before expiry (replace the old token), and POST /auth/logout. Opaque tokens last one hour, rotate on refresh and are stored as SHA-256 digests in PostgreSQL. Passwords use salted scrypt. Login throttling is per IP per process. Expired sessions need periodic cleanup before deployment.

| Endpoint | Permissions and fields |
|---|---|
| GET /properties and /properties/{id} | Owners, assigned brokers and facility managers, or admin. Prospects and tenants get an empty collection. |
| POST /properties or PATCH /properties/{id} | Owner only. name, slug, address, city, state, postalCode (six digits). PATCH accepts a subset. |
| GET or POST /properties/{id}/units | Same read scope. Owner creates with code, bedrooms, areaSqFt, askingRent and optional status AVAILABLE or OFFLINE. |
| PATCH /units/{id} | Owner changes unit fields. |
| POST /units/{id}/listings or PUT /listings/{id} | Owner submits title, description, monthlyRent and status DRAFT, PUBLISHED or ARCHIVED. Revisions are transactional. |
| GET /listings | All signed-in roles see published available inventory without current active leases. |
| GET /documents/{id} | Metadata for admin, property owner or current lease tenant. Storage keys are withheld. File streaming follows in Phase 5. |

Collection queries accept page and limit (default 20, maximum 50). Use archive and offline states to retain history. Inquiry, visit, application, lease, rent, payment and maintenance operations belong to Phase 3. Assessment 02 therefore continues there.

## Git

Create a feature branch before applying. Review git diff and git status, then stage the changes and commit with the message "Add rotating sessions and scoped property management APIs". Push your branch and request review. No remote actions are included.
