# PropertySphere • Phase 4 of 6

Stop the three development windows and apply install.py from the extracted upgrade to the Phase 3 folder. Run scripts/setup-phase4.ps1 and scripts/test-phase4.ps1. Start the existing three processes using scripts/start-phase1.ps1. Visit http://127.0.0.1:3086 and use the Phase 2 credentials. Confirm the services using scripts/verify-phase4.ps1. No database reset, new credentials or hosted services are needed.

## Walkthrough

- Owner and admin see portfolio totals. Admin has read access. Owners can add properties, units and listings, manage the property team, review applications, issue contracts, confirm deposits, activate leases, offer renewals, record sandbox payments and assign repairs.
- Brokers see their assigned inquiries, visits and applications. Contact an applicant or complete a past visit from its card.
- Prospects can search by city, maximum monthly rent and minimum bedrooms. For the original Indore demo use latitude 22.7196, longitude 75.8577 and radius 5 km. Near me requires browser permission. View details opens listing information with an external OpenStreetMap link where coordinates exist. The link sends the selected property's coordinates to OpenStreetMap. Apply directly or convert an inquiry.
- Create an owner draft from an approved application. The applicant accepts the sandbox lease. The owner confirms a positive deposit and activates the lease. Refresh or sign back in to see the tenant portal. Tenants can view their schedules, payments and deposits, respond to renewals, and report issues for a current lease.
- Facility managers can see property tickets and progress their assigned repairs. The requester or owner closes a resolved ticket.

## Design and assumptions

Next.js forwards requests to Express on loopback using an HTTP-only, SameSite Strict session cookie. Write requests require matching browser origin and the client header. Sign in again after one hour. Express owns authorization and sends only filtered listing measurements or portfolio aggregates to FastAPI on loopback. Keep the internal services private. Set API_INTERNAL_URL for Next.js and ANALYTICS_URL for Express only when moving from the default ports. FastAPI has no database access. If the analytics process is unavailable, the search and overview tabs show a service error. Other tabs remain usable.

Distances use a spherical Earth of radius 6,371 km and straight-line Haversine distance. Radius searches exclude homes without coordinates. Coordinate-free queries include them. The limit is 2,000 candidate listings before distance filtering. Narrow the city or price range for larger datasets. Mean rent covers all matching homes. Price per square foot is total monthly rent divided by total floor area. All displays assume INR.

Occupancy uses active date ranges divided by all units including offline inventory. Monthly contract rent includes current active leases. Gross annual yield uses 12 times this rent divided by total recorded property value, and is unavailable if any valuation is missing. Indicative value divides annual rent by an illustrative 5% gross yield. These are synthetic educational metrics. Arrears sum unpaid overdue installments. Repair costs sum recorded costs to date. Dates use UTC for lease bounds and browser local time for visit entry. Map tiles, real payments and legal signatures are outside this package.

## Tests and Git

The Python suite checks radius filtering, invalid coordinates, antimeridian distance, empty results and portfolio calculations. The optional browser probe expects the original available Indore listing and six shared-password demo users. With the services running, install Playwright in the virtual environment and run the probe using local Chrome.

```powershell
.\.venv\Scripts\python.exe -m pip install playwright
$env:CHROME_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
.\.venv\Scripts\python.exe scripts\browser-phase4.py
git status
git add apps services scripts docs
git commit -m "Build role portals, radius search and property analytics"
git push -u origin feature/property-portals
```

## Verification on Linux

The browser probe passed for owner, administrator, prospect, broker, tenant and facility manager on a fresh synthetic PostgreSQL database. The prospect used a 390-pixel viewport, searched within 5 km and opened listing details. The owner and administrator each saw one of two units occupied with ₹18,000 monthly contract rent. The four other roles received HTTP 403 from the analytics endpoint. All six Python tests passed. Redis, Docker Desktop and Windows PowerShell were unavailable in this run. The browser checks cover sign-in, initial portal access, radius search, details and sign-out. They do not cover every mutation.
