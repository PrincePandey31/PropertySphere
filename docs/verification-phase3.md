# Phase 3 verification report

Prepared and verified on 17 December 2026 in Linux using Node.js 24 and native PostgreSQL 16.16.

| Check | Result |
|---|---|
| Apply Phase 1 and Phase 2 migrations to a fresh database | Passed |
| Populate Phase 2 database then apply Phase 3 migration | Passed |
| Preserve prior session, password marker and existing paid rent | Passed |
| Re-run migration and demo schedule expansion | Passed; 11 missing schedules added, then 0 on repeat |
| Backend and frontend TypeScript checks | Passed |
| Express and rent-calendar tests | 12/12 passed |
| PostgreSQL integration tests | 16/16 passed |
| FastAPI health tests | 3/3 passed |
| Backend and frontend production build | Passed |

The database suite includes the previous 11 database checks and 1 six-role access scenario, plus 4 new multi-step lifecycle scenarios. These cover cross-owner and cross-tenant denial, inquiry conversion, duplicate visit/application prevention, signatures, deposits, rent schedules, payment reference replay, simultaneous competing activations, renewal and maintenance status. The competing activation scenario reports one success and one conflict with zero orphan rent or occupant rows for the unsuccessful lease.

The previous two migration files were compared against their original Phase 2 copies and their SHA-256 checksums match. Database clients and dependency versions were retained.

Native PostgreSQL was used for verification because Docker Desktop and Windows PowerShell are unavailable in this environment. Run the included PowerShell setup, tests and live verification on the target machine. The GitHub workflow remains unexecuted in the remote repository.
