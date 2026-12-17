# PropertySphere
 
**Phase 3 update** — See the [rental lifecycle setup and API guide](docs/phase3.md). The [Phase 2 authentication guide](docs/phase2.md) remains applicable. The original baseline instructions below are retained for reference.


Property listings, rental lifecycle and facility management platform. This repository contains Phase 3 of the six-phase educational implementation, using only synthetic data.

## Phase 1 scope

- Next.js App Router, TypeScript and Tailwind development workspace
- Express REST service with dependency-aware readiness, request IDs and safe errors
- FastAPI service scaffold with health endpoints
- PostgreSQL 16 schema managed through Prisma migrations, with native database constraints
- Redis 7 development dependency
- Repeatable synthetic seed, integration tests, service checks and starter GitHub Actions workflow

The landing page shows development status. Authentication, role enforcement, business APIs, analytics, integrations, and production deployment are later phases. Demo user rows do not have passwords yet.

## Requirements

Windows 11, PowerShell, Git, Docker Desktop running Linux containers, Node.js 22.12+ (Node 22 LTS recommended), Python 3.12 recommended (3.11–3.13 supported). Internet access is required for installing dependencies and pulling images. VS Code is optional.

## Windows setup

Extract the ZIP to P:\ so the project is P:\PropertySphere. From PowerShell:

```powershell
Set-Location P:\PropertySphere
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\setup-phase1.ps1
.\scripts\test-phase1.ps1
.\scripts\start-phase1.ps1
```

The setup creates and preserves a local .env with a randomly generated database password. It starts only PostgreSQL and Redis in Docker, installs locked Node packages, creates a Python virtual environment, generates Prisma Client, applies the database migration and seeds the database.

Three separate PowerShell windows run the frontend, API and analytics service. Once they are listening:

```powershell
.\scripts\verify-phase1.ps1
Start-Process 'http://127.0.0.1:3086'
```

For gradual startup on machines with limited RAM, launch each script individually in its own PowerShell window. Use Ctrl+C in the corresponding service window to stop it. Stop the Docker dependencies without deleting volumes:

```powershell
.\scripts\stop-infra.ps1
```

To build on demand (can consume extra RAM), run `npm.cmd run build`. Close development service windows first if necessary.

## Endpoints

| Service | Address |
| --- | --- |
| Next.js frontend | http://127.0.0.1:3086 |
| API liveness | http://127.0.0.1:5286/health |
| API readiness | http://127.0.0.1:5286/ready |
| API root | http://127.0.0.1:5286/api/v1 |
| Analytics liveness | http://127.0.0.1:8286/health |
| Analytics readiness | http://127.0.0.1:8286/ready |
| Analytics OpenAPI UI | http://127.0.0.1:8286/docs |
| PostgreSQL (local only) | 127.0.0.1:55486 |
| Redis (local only) | 127.0.0.1:56386 |

## Demo records

| Role | Synthetic email |
| --- | --- |
| Administrator | admin@propertysphere.example |
| Owner | owner@propertysphere.example |
| Broker | broker@propertysphere.example |
| Prospective tenant | prospect@propertysphere.example |
| Active tenant | tenant@propertysphere.example |
| Facility manager | facility@propertysphere.example |

There is no functional sign-in in Phase 1. The seed creates one fictional property in Indore, two units, a published listing, a listing revision, broker and facility assignments, an inquiry and visit, an approved application, a signed/active lease, an occupant, a rent entry, deposit and maintenance ticket. IDs are deterministic and rerunning the seed preserves existing records.

## Database and tests

```powershell
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:db
```

The database tests use unique synthetic fixture keys in transactions that always roll back. Use the local development database only. The tests exercise database-level protection against overlapping leases, invalid sign-off, duplicates and invalid monetary amounts. Test logs are stored by test-phase1.ps1 in the ignored evidence directory.

Read [architecture](docs/architecture.md), [database design](docs/database.md), [assessment 03](docs/assessments/03-database.md) and [Git collaboration](docs/assessments/10-git.md) for review preparation.

## Git and GitHub

If this is a new project, create an empty GitHub repository named PropertySphere, without a pre-created README. Then:

```powershell
git init -b main
git add .
git status
git commit -m "Initialize PropertySphere foundation and relational schema"
git remote add origin https://github.com/PrincePandey31/PropertySphere.git
git push -u origin main
```

Check the remote before pushing if a repository already exists. Complete the branch-protection and PR workflow in docs/assessments/10-git.md. No secrets, passwords, build outputs or dependency directories should be committed.

## Troubleshooting

- Docker engine unavailable: start Docker Desktop and wait until the Linux engine is ready.
- Port collision: inspect with `Get-NetTCPConnection -LocalPort 55486,56386,5286,3086,8286 -ErrorAction SilentlyContinue`. Do not stop unrelated applications. Choose unused ports and update the matching .env, service script and probe URLs together.
- Prisma file rename EPERM: close only this project's API and Prisma Studio processes, then rerun db:generate.
- PostgreSQL password mismatch: an existing volume retains its original password. Restore the matching .env rather than deleting data.
- npm install interrupted: close this project's running Node processes, then retry npm.cmd ci. Do not remove the persistent database volumes.
- Readiness returns 503: inspect docker compose ps and docker compose logs, confirm .env URLs and check the API service terminal.

## Limitations

All components are local development scaffolding. The database and Redis are loopback-only. Redis is deliberately unauthenticated for this isolated local setup and must be secured before deployment. No real property records, signatures, legal contracts or financial transactions are used. Phase 2 will establish application identities, refresh/revocation and authorization rules before exposing private resources.

## Phase 5 — Integrations and quality gates
The Phase 5 upgrade adds signed synthetic payment and signature callbacks, private PDF storage, persisted in-app notifications, a delivery worker, OpenAPI/Swagger, Docker images and CI. See [Phase 5 setup and demo walkthrough](docs/phase5.md). The system still uses synthetic data. Real payments, legally valid electronic signatures and actual email/SMS are not implemented.
