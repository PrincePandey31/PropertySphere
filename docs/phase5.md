# PropertySphere — Phase 5 of 6: integrations and quality gates

## Upgrade on Windows (existing Phase 4 project)

Close the PropertySphere API, frontend and analytics development terminals, plus any other PropertySphere server using ports 3086 or 5286. Do not close unrelated services. Download and extract the ZIP to P:\PropertySphere-Phase-5. Run:

```powershell
cd P:\PropertySphere
python P:\PropertySphere-Phase-5\install.py P:\PropertySphere
powershell -ExecutionPolicy Bypass -File .\scripts\setup-phase5.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\test-phase5.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\start-phase5.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\verify-phase5.ps1
```

The installer verifies every touched file against the Phase 4 baseline, makes source backups and refuses conflicting local edits. Setup adds missing integration settings to .env, preserves the original password and database settings, runs npm ci, generates Prisma, and applies the additive migration. It never resets the database, clears data or changes demo passwords. Do not use docker compose down -v.

Use http://127.0.0.1:3086 (web), http://127.0.0.1:5286/docs/ (Swagger) and http://127.0.0.1:5286/openapi.json (OpenAPI 3.0.3). Continue using existing Phase 2 credentials. API docs require an Authorization bearer token for protected routes. Login through /api/v1/auth/login with your own existing demo credentials, copy accessToken, and use Authorize in Swagger. Browser cookies remain HTTP-only.

For lower memory, use `powershell -ExecutionPolicy Bypass -File .\scripts\start-phase5.ps1 -Native`. This launches five native processes and leaves PostgreSQL/Redis in Docker. Stop the full container stack first if switching modes, using the command below (existing DB volumes retained). Native PDF files live under .private-documents; Docker PDF files live in the property_documents named volume. Switching modes will not automatically copy PDF bytes. Choose one mode and stay in it until storage is migrated. The optional S3 adapter can share a private bucket between modes.

## Sandbox walkthrough

- Owner creates an approved applicant's draft lease and selects **Issue sandbox signature**. The prospective tenant opens **E-sign sandbox**, reviews the lease dates, rent and deposit, and accepts or declines. The separately running sandbox posts an HMAC-signed callback to Express. A successful callback marks the envelope successful and the unchanged draft signed. Owner confirms deposit when required and activates the lease. The Phase 3 direct acceptance route remains available for legacy leases without envelopes; the new UI uses the envelope workflow.
- Tenant opens **Rent schedule** and selects **Create sandbox payment** for an unpaid installment. Open **Sandbox payments** and choose either simulation. Failure leaves rent unpaid; success creates the payment and settles the installment atomically. The amount and currency are derived from the stored rent, not browser input. Event replay is idempotent, changed event IDs with different payloads are rejected, and a manual payment that already settled rent causes the pending gateway intent to resolve as a conflict on a successful callback. Owner can still record manual sandbox payments.
- Owner uploads a synthetic PDF of at most 2 MiB from a lease card. **Private documents** lists metadata. Only the owner of the associated property, administrator, or currently active tenant has document access. A prospective tenant cannot read private documents. Download verifies the stored SHA-256 and size. Older metadata-only documents cannot be downloaded unless migrated separately.
- The worker scans every 15 seconds, marks past due rent overdue, and creates deduplicated notifications for rent, payment results, signature envelopes, application decisions and repair status. Open **Notifications** to check and mark messages read. The delivery sandbox writes idempotent receipt files, retries failures with backoff and marks a notification failed after five failed attempts. It does not send email or SMS.

All payments, signatures and notification deliveries are synthetic. No real financial transactions, card details, legally binding signatures, or actual messaging integrations are included. The PDF checks validate size, filename, header, and integrity; they do not parse or malware-scan the entire PDF. Use fictional files only.

## Storage configuration

Default: local private storage. The Docker compose configuration mounts a persistent, non-public volume into the non-root API container. A local installation uses the ignored .private-documents directory. An optional S3-compatible adapter is included using AWS SDK v3. To use it, provision a private bucket yourself, restrict credentials to intended bucket and object actions (GetObject, PutObject, DeleteObject), and configure DOCUMENT_STORAGE=s3, S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY and S3_SECRET_KEY in .env. For native S3 set the endpoint accessible from Windows; for Docker use an accessible endpoint from the API container (not container loopback). Storage is not provisioned automatically. Do not change the storage backend after uploading without moving the objects. S3 operation has not been integration-tested against a live bucket. No cloud account required for the default mode.

## Containers and operations

The base Compose file retains the Phase 1 PostgreSQL and Redis named volumes. Phase 5 adds migration, API, worker, analytics, sandbox and web services. The sandbox and analytics bind only inside the bridge network. Web/API and base database/cache ports bind on loopback. API readiness checks database/Redis; analytics and sandbox each have their own health check. The migration service runs before the API and worker. Do not publish these ports directly.

```powershell
docker compose -f compose.yaml -f compose.phase5.yaml ps
docker compose -f compose.yaml -f compose.phase5.yaml logs --tail 60 api worker sandbox
docker compose -f compose.yaml -f compose.phase5.yaml down
```

Stopping retains volumes. For native mode close the five terminal windows instead. Do not use down -v. Phase 6 will cover backup/restore, deployment, monitoring and incident drills. Back up the database and document volume before production-like changes.

## Tests and CI

Native tests cover readiness, lifecycle, access controls, callback authentication and stale timestamps, signed callback replay and changed payload rejection, exact amount validation, failed and successful payment, scoped signature actions, PDF access and storage. Tests use isolated synthetic fixtures. The notification worker test is enabled only via RUN_WORKER_TESTS=true in a disposable database because a worker tick scans the database globally. For routine local testing leave the worker stopped and RUN_WORKER_TESTS unset. Unit tests validate the OpenAPI syntax and operation coverage. GitHub Actions uses real PostgreSQL/Redis, Node 22 and Python 3.12, followed by a separate container build/smoke job. The workflow runs on push/pull request. Check the remote result rather than assuming CI succeeds. API documentation enumerates implemented route operations, request bodies, path parameters, auth and common response statuses; response models are intentionally generic for existing endpoints.

```powershell
git status
git switch -c feature/integrations-quality
git add apps services scripts docs docker .github .dockerignore .gitignore .env.example compose.phase5.yaml package-lock.json README.md
git commit -m "Implement sandbox integrations, private documents, worker and quality gates"
git push -u origin feature/integrations-quality
```

No Ollama, hosted AI model, or external payment/signature key is needed.
