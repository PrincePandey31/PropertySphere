# Phase 3 of 6 | Rental lifecycle engine

PropertySphere now supports the inquiry-to-rental workflow through authenticated, scoped REST endpoints. Phase 2 sessions remain valid until their normal expiry. The user-facing portals are planned for Phase 4.

## Install and run on Windows

Stop this project's development service terminals with Ctrl+C. Keep Docker Desktop running. Extract the upgrade archive into a separate directory, then run:

```powershell
Set-Location P:\PropertySphere
Set-ExecutionPolicy -Scope Process Bypass
python P:\PropertySphere-Phase-3\install.py P:\PropertySphere
.\scripts\setup-phase3.ps1
.\scripts\test-phase3.ps1
.\scripts\start-phase1.ps1
```

The installer compares files against the delivered Phase 2 source, backs up replaced files in the extracted upgrade folder, and leaves modified files untouched if a conflict is detected. It never copies .env or a database volume. Setup applies two forward-only migrations and fills missing rent dates on the unchanged original synthetic lease. It does not rotate demo passwords or delete sessions.

When the services are ready, use a separate PowerShell window:

```powershell
Set-Location P:\PropertySphere
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\verify-phase3.ps1
```

Enter the owner and tenant passwords set during Phase 2. The live probe signs in, reads scoped collections, and signs out. The separate automated suite runs actual rental workflows using isolated synthetic fixtures and removes only its own test records.

## Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Submitted
    Submitted --> Rejected
    Submitted --> Withdrawn
    Submitted --> Approved
    Approved --> Draft
    Draft --> Signed
    Signed --> Active
    Draft --> Cancelled
    Signed --> Cancelled
    Active --> Active: Accepted renewal
    Active --> Ended: End date reached
    Ended --> [*]
    Cancelled --> [*]
    Rejected --> [*]
    Withdrawn --> [*]
```

An available published listing can receive inquiries, visits and applications. Supplying inquiryId during application submission links and closes an open inquiry owned by the applicant for the same listing. An owner decides a submitted application. A broker can handle inquiries and visits for assigned properties and view their applications, but cannot approve an application. Application approval is not a tenancy.

An owner creates a lease draft with exact agreed dates, monthly rent and deposit. Only its applicant can accept the draft via the explicit sandbox sign action. A nonzero deposit must be recorded as held by the owner after signing. Activation checks the approved application, signed lease, held deposit, unit status, end date and availability. PostgreSQL prevents overlapping active ranges within the same unit, including concurrent requests. Activation creates occupant and rent records and promotes a prospective tenant to TENANT in one transaction. Future leases may be activated before their start; occupancy, document access and maintenance eligibility use the actual date bounds. No legal signature is created.

Renewal offers extend the existing lease at the same monthly rent and deposit terms. Acceptance is a separate authenticated tenant action; the accepted offer stores both date bounds and a timestamp. No extension is written before acceptance. Competing reservations are checked at both offer and acceptance. At the end date the owner closes the lease; closing or cancelling changes its application to CLOSED, retaining history and permitting another application.

Rent is charged on the starting date of each monthly period. The day is clamped to the last day of shorter months. The last partial period is prorated by actual elapsed UTC days, rounded to two decimal places (minimum one minor currency unit for the positive amount constraint). Renewal periods use the previous end date as their new anchor. Each initial term or extension supports up to 36 months to bound schedule generation. End dates are exclusive. Rent overdue status is calculated for reads and can be persisted using the refresh endpoint. Paid rent is preserved. Deposits are recorded as pending, held, refunded, or forfeited. Deposit settlement entries are bookkeeping only; legal policies and real transfers are outside scope.

Owners record an exact full installment against a unique manual sandbox reference. The same request returns the original payment; a reference for a different installment or amount is rejected. Rent changes and payment creation are transactional. No card or bank data is accepted. Real gateway integration and signed payment webhooks belong to Phase 5.

Maintenance requests can be raised by the current tenant for their leased unit or by its owner. The owner assigns a facility manager already assigned to the property. The assigned manager starts work and resolves it, optionally recording cost. The requester or owner closes a resolved issue. An owner can reassign a ticket before resolution. A facility assignment cannot be removed while that manager has open assigned work.

## Endpoint reference

Base URL is http://127.0.0.1:5286/api/v1. Phase 2 authentication is unchanged. Login via POST /auth/login. Present Authorization: Bearer ACCESS_TOKEN. All list endpoints accept page (default 1) and limit (default 20, maximum 50). Monetary inputs are numeric with at most two decimals. Date strings use YYYY-MM-DD, and visit timestamps include an explicit timezone. Successful mutations return JSON, except assignment updates and logout which return 204.

| Method and path | Request body | Authorization |
|---|---|---|
| GET /listings | — | All signed-in roles; published available listings |
| GET /properties/{id}/assignments | — | Owner or admin |
| PUT /properties/{id}/assignments | email, role (BROKER or FACILITY), assigned (boolean) | Owner |
| GET /inquiries | — | Own inquiries, scoped owner/broker or admin |
| POST /inquiries | listingId, message | Prospect or tenant |
| PATCH /inquiries/{id}/status | status (CONTACTED or CLOSED) | Scoped owner/broker; applicant may close |
| GET /visits | — | Own visits, scoped owner/broker or admin |
| POST /visits | listingId, scheduledAt | Prospect or tenant |
| PATCH /visits/{id}/status | status (COMPLETED or CANCELLED) | Scoped owner/broker; applicant may cancel |
| GET /applications | — | Own applications, scoped owner/broker or admin |
| POST /applications | listingId, optional inquiryId | Prospect or tenant |
| PATCH /applications/{id}/status | status (APPROVED, REJECTED or WITHDRAWN) | Owner decides, applicant withdraws |
| GET /leases | — | Lease tenant, owning owner or admin |
| POST /leases | applicationId, startsOn, endsOn, monthlyRent, depositAmount | Owner |
| POST /leases/{id}/sign | accept (true) | Applicant on that lease |
| POST /leases/{id}/activate | — | Owner |
| POST /leases/{id}/cancel | — | Owner, draft or signed only |
| POST /leases/{id}/end | — | Owner, active and past end date |
| GET /renewals | — | Lease tenant, owning owner or admin |
| POST /leases/{id}/renewals | newEnd | Owner |
| POST /renewals/{id}/accept | accept (true) | Lease tenant |
| POST /renewals/{id}/cancel | — | Owner |
| GET /rent | — | Lease tenant, owning owner or admin |
| POST /rent/refresh-overdue | — | Owner or admin |
| POST /rent/{id}/record-payment | amount, reference | Owner |
| GET /payments | — | Lease tenant, owning owner or admin |
| GET /deposits | — | Lease tenant, owning owner or admin |
| PATCH /deposits/{id}/status | status (HELD, REFUNDED or FORFEITED) | Owner |
| GET /maintenance | — | Requester, owning owner, assigned property facility manager, admin |
| POST /maintenance | unitId, title, description | Owner or current lease tenant |
| POST /maintenance/{id}/assign | managerId | Owner |
| PATCH /maintenance/{id}/status | status (IN_PROGRESS, RESOLVED or CLOSED), optional cost on resolution | Assigned manager/owner advances; requester/owner closes |

A forbidden action returns 403. Scoped resources that do not belong to the caller return 404 on item mutations. Invalid inputs return 400. Duplicate applications, duplicate scheduled visits, overlapping leases and invalid state changes return 409. Successful creations return 201. Replayed sandbox payments return 200. Response collections omit password hashes, token digests and document storage keys.

## Demonstration from the terminal

Use verify-phase3.ps1 for the quickest live demo. The automated tests exercise the full workflow including application approval, concurrent activation, rent generation, exact payment replay, renewal, assignment, and maintenance resolution. They use actual PostgreSQL, test users, unique IDs and explicit scoped teardown.

To inspect a collection manually, use a Phase 2 demo token without printing it:

```powershell
$base = 'http://127.0.0.1:5286/api/v1'
$secret = Read-Host 'Owner demo password' -AsSecureString
try {
    $body = @{email='owner@propertysphere.example';password=[Net.NetworkCredential]::new('', $secret).Password} | ConvertTo-Json
    $login = Invoke-RestMethod -Method Post -Uri "$base/auth/login" -ContentType 'application/json' -Body $body
    $headers = @{Authorization="Bearer $($login.accessToken)"}
    Invoke-RestMethod -Uri "$base/applications" -Headers $headers
    Invoke-RestMethod -Uri "$base/leases" -Headers $headers
    Invoke-RestMethod -Uri "$base/rent" -Headers $headers
    Invoke-RestMethod -Method Post -Uri "$base/auth/logout" -Headers $headers | Out-Null
} finally {
    $secret.Dispose()
    $body = $login = $headers = $null
}
```

## Remaining work

Phase 4 adds graphical login, role-specific portals, geospatial search and Python analytics. Phase 5 introduces external integrations, full API documentation, worker scheduling, broader end-to-end/security tests and production containerization. Phase 6 covers deployment and operations. No actual payment transfer, legally binding e-signature, real tenant data, or automatic overnight worker is included in this phase.

## Git

After Phase 2 has been committed, create a dedicated branch from your current Phase 2 branch or merged main before applying the patch. After verifying Phase 3:

```powershell
git status
git add .
git commit -m "Implement rental lifecycle, lease activation, renewals, rent and maintenance"
git push -u origin feature/rental-lifecycle
```

Review the migration SQL and attach the test transcript to the pull request. Never commit the .env file or credentials.
