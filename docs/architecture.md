# Architecture

```mermaid
flowchart TD
    Browser --> Web[Next.js]
    Web --> API[Express]
    API --> PG[(PostgreSQL)]
    API --> Cache[(Redis)]
    Analyst[FastAPI scaffold]
```

The frontend currently makes a server-side readiness request. Express will own authorization, public APIs, business transactions and the PostgreSQL schema. Redis is reserved for cache and background queues; Phase 1 probes connectivity only. FastAPI is independent and currently exposes its own liveness/readiness; bounded analytics and geospatial operations will be added in Phase 6 via internal service calls. No service duplicates business data. PostgreSQL is the authoritative datastore.

Phase 1 uses explicit decimal currency amounts and date-only lease/rent bounds. A heavier multi-service deployment is deferred to containerization and integration phases to conserve RAM during development.
