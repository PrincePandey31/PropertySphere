# Phase 1 preparation verification

Executed on 17 December 2026 in Linux with Node.js 24.24.0, Python 3.12.16, and a temporary native PostgreSQL 16.16 cluster. PostgreSQL was started over TCP for these tests. The delivery uses Docker Compose for PostgreSQL and Redis on the Windows development machine.

| Check | Result |
| --- | --- |
| Prisma schema validation | Passed |
| Prisma client generation | Passed |
| Initial PostgreSQL migration | Passed |
| Synthetic seed (two runs) | Passed |
| Backend and frontend TypeScript checks | Passed |
| Express tests | 8/8 passed |
| PostgreSQL integration tests | 11/11 passed |
| FastAPI HTTPX tests | 3/3 passed |
| Express and Next.js production builds | Passed |

## Database test cases

- Exact decimal storage and relation retrieval
- Duplicate submitted/approved rental application prevention
- Overlapping active lease rejection
- Adjacent non-overlapping leases
- Approval requirement for active leases
- Signature timestamp requirement
- Composite application/tenant identity constraint
- Negative rent rejection
- Inverted lease date rejection
- Approval revocation prevention
- Duplicate provider payment reference prevention

The database tests use generated fixtures that roll back. PostgreSQL logs of constraint failures are expected for these negative cases.

## Remaining environment verification

Docker and PowerShell were not available in the preparation environment, and Redis was not run there. The Windows Compose startup, live Redis readiness and end-to-end service probes must be verified via setup-phase1.ps1 and verify-phase1.ps1 on the target machine. GitHub Actions and branch-protection evidence must be collected in the actual repository. The tests above do not establish completion of future phases or production readiness.
