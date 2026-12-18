# PropertySphere – Real Estate & Property Management Platform

PropertySphere is a full-stack real estate and property management platform designed to simplify property listings, rental applications, lease management, rent collection, maintenance operations and property analytics.

I developed this project to demonstrate practical full-stack development, backend engineering, database management, Python analytics, secure API development and DevOps practices through a real-world business application.

---

## Project Overview

PropertySphere provides a centralized platform where property owners, brokers, prospective tenants, existing tenants, facility managers and administrators can manage their respective operations.

The platform covers the complete rental lifecycle, from property discovery and application submission to lease activation, rent payments, maintenance and lease settlement.

## Key Features

- Secure authentication and authorization
- Role-based access control
- Property and rental unit management
- Property listing management
- Advanced property search and filtering
- Location-based property discovery
- Property inquiries and site visits
- Rental application management
- Lease agreement management
- Rent schedule generation
- Security deposit tracking
- Sandbox payment processing
- Simulated electronic signatures
- Maintenance request management
- Property document management
- In-app notifications
- Property performance analytics
- Interactive role-based dashboards
- REST API documentation
- Docker containerization
- CI/CD configuration
- Database backup and recovery
- Incident simulation and monitoring

---

## Technology Stack

| Category | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Backend | Node.js, Express.js |
| Analytics Service | Python, FastAPI |
| Database | PostgreSQL |
| ORM | Prisma |
| Cache and Background Processing | Redis |
| Authentication | Token-based authentication |
| Password Security | Scrypt |
| API Documentation | Swagger, OpenAPI |
| Backend Testing | Vitest |
| Python Testing | Pytest |
| Containerization | Docker, Docker Compose |
| CI/CD | GitHub Actions |
| Deployment | Cloudflare Tunnel |
| Version Control | Git and GitHub |
| Development Environment | VS Code, PowerShell |

---

## System Architecture

PropertySphere follows a modular, service-oriented architecture.

```text
                   User / Browser
                         |
                         v
                Next.js Frontend
                         |
                         v
                 Express REST API
                         |
        +----------------+----------------+
        |                |                |
        v                v                v
    PostgreSQL        Redis         Python FastAPI
        |                |                |
        v                v                v
   Business Data    Background       Analytics and
                       Worker        Location Search
                         |
             +-----------+-----------+
             |                       |
             v                       v
      Document Storage       Integration Sandbox
```

### Architecture Highlights

- Separation of frontend, backend and analytics services.
- Centralized business logic and authorization.
- Relational database with integrity constraints.
- Background processing using Redis.
- Independent Python analytics service.
- Containerized application infrastructure.
- Secure communication between application components.

---

## User Roles

### 1. Administrator

- Monitor platform operations.
- View portfolio analytics.
- Monitor property occupancy.
- Review rental income and outstanding dues.
- Monitor overall property performance.

### 2. Property Owner

- Add and manage properties.
- Create rental units.
- Publish property listings.
- Review rental applications.
- Approve or reject applications.
- Manage lease agreements.
- Track rental income.
- Monitor security deposits.
- Review maintenance activities.

### 3. Broker

- Manage property inquiries.
- Coordinate property visits.
- Track prospective tenants.
- Manage rental opportunities.
- Support property discovery and rental workflows.

### 4. Prospect

- Browse available properties.
- Search properties by location.
- Filter properties by budget and bedrooms.
- View property details.
- Submit rental applications.
- Track application progress.

### 5. Tenant

- View active lease agreements.
- Check monthly rent schedules.
- View outstanding rent.
- Simulate rent payments.
- Track security deposits.
- Submit maintenance requests.
- Access authorized rental documents.

### 6. Facility Manager

- View assigned maintenance requests.
- Manage maintenance activities.
- Update maintenance status.
- Record issue resolution.
- Track property maintenance operations.

---

## Demo Accounts

The following accounts are available for demonstrating different user roles.

| Role | Email |
|---|---|
| Administrator | admin@propertysphere.example |
| Property Owner | owner@propertysphere.example |
| Broker | broker@propertysphere.example |
| Prospect | prospect@propertysphere.example |
| Tenant | tenant@propertysphere.example |
| Facility Manager | facility@propertysphere.example |

**Password:** Use the demo password configured during project setup.

All demo accounts are intended for educational and demonstration purposes.

---

## Application Modules

### Authentication and Authorization

- Secure user login.
- Password hashing.
- Access and refresh token management.
- Session revocation.
- Login rate limiting.
- Role-based permissions.
- Resource-level authorization.

### Property Management

- Property creation and management.
- Rental unit management.
- Property address and location information.
- Property availability tracking.
- Listing publication.
- Rental price management.

### Property Search

- City-based search.
- Budget filtering.
- Bedroom filtering.
- Geographic radius search.
- Property availability filtering.
- External OpenStreetMap links.

### Rental Application Management

- Rental application submission.
- Application status tracking.
- Owner approval and rejection.
- Duplicate application prevention.
- Application history.

### Lease Management

- Lease creation.
- Lease acceptance.
- Lease activation.
- Lease renewal.
- Lease termination.
- Lease document management.
- Prevention of overlapping active leases.

### Rent Management

- Monthly rent schedules.
- Outstanding rent tracking.
- Overdue rent monitoring.
- Sandbox payment processing.
- Payment history.
- Duplicate payment prevention.

### Security Deposit Management

- Deposit tracking.
- Deposit confirmation.
- Deposit transaction history.
- Deposit settlement.

### Maintenance Management

- Maintenance request submission.
- Facility manager assignment.
- Maintenance status updates.
- Issue resolution tracking.
- Maintenance cost monitoring.

### Document Management

- Private PDF document storage.
- Authorized document access.
- Document upload and download.
- S3-compatible storage adapter.
- Simulated electronic signature workflows.

### Notification Management

- In-app notifications.
- Rental workflow updates.
- Payment-related notifications.
- Maintenance-related updates.

---

## Complete Rental Workflow

```text
Owner Creates Property
          |
          v
Owner Adds Rental Unit
          |
          v
Owner Publishes Listing
          |
          v
Prospect Searches Property
          |
          v
Property Inquiry / Site Visit
          |
          v
Prospect Submits Application
          |
          v
Owner Reviews Application
          |
     +----+----+
     |         |
 Rejected   Approved
               |
               v
        Lease Agreement
               |
               v
        Lease Acceptance
               |
               v
       Deposit Confirmation
               |
               v
         Lease Activation
               |
       +-------+--------+
       |       |        |
      Rent  Maintenance Renewal
       |       |        |
       +-------+--------+
               |
               v
        Lease Settlement
```

---

## Database Design

PostgreSQL is used as the primary relational database, with Prisma responsible for database access and migrations.

### Core Data Entities

- Users
- Roles
- Properties
- Rental Units
- Property Listings
- Listing Revisions
- Property Inquiries
- Site Visits
- Rental Applications
- Lease Agreements
- Rent Schedules
- Payments
- Security Deposit Transactions
- Maintenance Requests
- Documents
- Notifications

### Conceptual Entity Relationship Diagram

```mermaid
erDiagram
    USER ||--o{ PROPERTY : owns
    PROPERTY ||--o{ UNIT : contains
    UNIT ||--o{ LISTING : has
    USER ||--o{ APPLICATION : submits
    LISTING ||--o{ APPLICATION : receives
    LISTING ||--o{ INQUIRY : receives
    INQUIRY ||--o{ SITE_VISIT : schedules
    UNIT ||--o{ LEASE : supports
    USER ||--o{ LEASE : participates
    LEASE ||--o{ RENT_SCHEDULE : generates
    RENT_SCHEDULE ||--o{ PAYMENT : receives
    LEASE ||--o{ DEPOSIT_TRANSACTION : records
    LEASE ||--o{ MAINTENANCE_REQUEST : contains
    LEASE ||--o{ DOCUMENT : includes
```

### Database Integrity

- Referential integrity.
- Unique constraints.
- Transaction-based business operations.
- Prevention of overlapping active leases.
- Duplicate application prevention.
- Payment idempotency.
- Repeatable database migrations.

The diagram represents the conceptual business model rather than an exact export of the Prisma schema.

---

## Python Analytics Service

PropertySphere uses a separate Python FastAPI service for property analytics and location-based calculations.

### Analytics Capabilities

- Property occupancy analysis.
- Rental income analysis.
- Rental yield indicators.
- Outstanding rent analysis.
- Maintenance cost analysis.
- Estimated property valuation indicators.
- Geographic distance calculations.

### Example Analytics Calculations

**Occupancy Rate**

```text
Occupancy Rate = (Occupied Units / Total Eligible Units) × 100
```

**Annual Rental Income**

```text
Annual Rental Income = Monthly Rental Income × 12
```

**Gross Rental Yield**

```text
Rental Yield = (Annual Rental Income / Property Value) × 100
```

**Estimated Property Valuation**

```text
Estimated Valuation = Annual Rental Income / Assumed Yield Rate
```

These calculations illustrate the analytics concepts used in the project. Estimated valuations are not professional property appraisals.

---

## Project Development Phases

### Phase 1 – Project Foundation

- Project initialization.
- Monorepo foundation.
- PostgreSQL database configuration.
- Prisma schema and migrations.
- Database seed data.
- Development environment setup.
- Initial automated tests.
- Git repository initialization.

### Phase 2 – Authentication and Property APIs

- Authentication system.
- Role-based authorization.
- User access management.
- Property management APIs.
- Rental unit management.
- Property listing APIs.
- Input validation.
- Resource ownership verification.

### Phase 3 – Rental Lifecycle

- Rental application workflows.
- Application approval and rejection.
- Lease management.
- Rent schedule generation.
- Security deposit management.
- Maintenance workflows.
- Transaction and business rule validation.

### Phase 4 – Frontend and Analytics

- Responsive frontend application.
- Role-based dashboards.
- Property search interface.
- Geographic property filtering.
- Python analytics integration.
- Portfolio performance indicators.

### Phase 5 – Integrations, Testing and DevOps

- Sandbox payment integration.
- Simulated electronic signatures.
- Private document storage.
- In-app notifications.
- Signed integration callbacks.
- Replay protection.
- Automated testing.
- Docker configuration.
- GitHub Actions workflow.
- OpenAPI documentation.

### Phase 6 – Deployment and Reliability

- Deployment automation.
- Production-oriented Docker configuration.
- Cloudflare Tunnel setup.
- Health and readiness verification.
- Database backup.
- Recovery drill tooling.
- Incident simulation.
- Monitoring utilities.
- Final project documentation.

---

## Getting Started

### Prerequisites

Make sure the following software is installed:

- Git
- Node.js 22 or compatible version
- Python 3.12 recommended
- Docker Desktop
- Docker Compose
- Visual Studio Code
- Windows PowerShell

Ollama and heavy local AI models are not required.

### Clone the Repository

```bash
git clone https://github.com/PrincePandey31/PropertySphere.git
cd PropertySphere
```

### Create Python Virtual Environment

```powershell
python -m venv .venv
```

Activate the environment:

```powershell
.\.venv\Scripts\Activate.ps1
```

If PowerShell blocks script execution:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
```

### Initial Setup

```powershell
.\scripts\setup-phase1.ps1
```

Run initial verification:

```powershell
.\scripts\test-phase1.ps1
```

Configure the required environment variables and complete the setup instructions supplied with the later development phases before deploying the full application.

---

## Environment Configuration

The application uses environment variables for sensitive configuration and service connectivity.

Configuration categories include:

- Database connection settings.
- PostgreSQL credentials.
- Redis connection settings.
- Authentication secrets.
- Integration callback secrets.
- Analytics service configuration.
- Document storage configuration.
- Public application origin.
- Demo account configuration.

Environment files containing passwords, API keys and other sensitive information should never be committed to GitHub.

---

## Running the Application

Start Docker Desktop before executing the deployment commands.

```powershell
cd P:\PropertySphere
```

Activate the Python environment:

```powershell
.\.venv\Scripts\Activate.ps1
```

Deploy the application:

```powershell
python scripts/phase6.py deploy
```

Verify the deployment:

```powershell
python scripts/phase6.py verify
```

Open the frontend:

http://127.0.0.1:3086

### Service URLs

| Service | URL |
|---|---|
| Frontend | http://127.0.0.1:3086 |
| Backend API | http://127.0.0.1:5286 |
| API Readiness | http://127.0.0.1:5286/ready |
| Swagger Documentation | http://127.0.0.1:5286/docs/ |
| OpenAPI Specification | http://127.0.0.1:5286/openapi.json |
| Python Analytics | http://127.0.0.1:8286 |
| FastAPI Documentation | http://127.0.0.1:8286/docs |

### Service Ports

| Service | Port |
|---|---|
| Frontend | 3086 |
| Backend | 5286 |
| PostgreSQL | 55486 |
| Redis | 56386 |
| Python Analytics | 8286 |

Internal service URLs may depend on the selected Docker or native development configuration.

---

## How to Use PropertySphere

### Step 1 – Create a Property

Login using the property owner account.

Create a property using the following sample information:

| Field | Sample Value |
|---|---|
| Property Name | Green Valley Residency |
| Property Type | Apartment |
| City | Indore |
| State | Madhya Pradesh |
| Address | Vijay Nagar, AB Road |
| Postal Code | 452010 |
| Latitude | 22.7533 |
| Longitude | 75.8937 |

### Step 2 – Add a Rental Unit

| Field | Sample Value |
|---|---|
| Unit Number | A-101 |
| Bedrooms | 2 |
| Bathrooms | 2 |
| Area | 1200 sq. ft. |
| Monthly Rent | INR 18,000 |
| Security Deposit | INR 36,000 |

### Step 3 – Publish a Listing

Create a listing for the rental unit and make it available to prospective tenants.

### Step 4 – Search for Properties

Login using the prospect account.

Search using:

- City: Indore
- Maximum Budget: INR 25,000
- Minimum Bedrooms: 2

Select an available property and submit a rental application.

### Step 5 – Review Application

Login using the property owner account and review the submitted application.

Approve the application to proceed with the lease workflow.

### Step 6 – Activate Lease

Complete the lease agreement, acceptance and required deposit confirmation.

### Step 7 – Manage Rent

Login using the tenant account associated with the lease.

View rent schedules and simulate a rental payment.

### Step 8 – Submit Maintenance Request

Create a maintenance request with a sample issue such as:

```text
Title: Kitchen Water Leakage
Description: Water is leaking from the kitchen tap.
```

### Step 9 – Resolve Maintenance Request

Assign the request to a facility manager through the authorized workflow.

Login using the facility manager account and update the request status until resolution.

### Step 10 – Review Analytics

Login using the administrator or property owner account to review available property analytics.

All sample property information is fictional and intended for demonstration.

---

## API Documentation

PropertySphere provides REST APIs for communication between frontend and backend services.

API documentation is available through Swagger UI:

http://127.0.0.1:5286/docs/

OpenAPI specification:

http://127.0.0.1:5286/openapi.json

### API Categories

| Category | Operations |
|---|---|
| Authentication | Login, refresh and logout |
| Properties | Create, retrieve and manage properties |
| Units | Rental unit management |
| Listings | Listing creation and publication |
| Search | Property discovery and filtering |
| Inquiries | Inquiry and site visit management |
| Applications | Application submission and review |
| Leases | Lease lifecycle management |
| Rent | Rent schedules and outstanding dues |
| Payments | Sandbox payment processing |
| Deposits | Deposit tracking and settlement |
| Maintenance | Request management |
| Documents | Secure upload and download |
| Analytics | Property performance indicators |
| Notifications | In-app notifications |

The OpenAPI specification contains the exact endpoint paths, request schemas and response contracts.

---

## Security Implementation

Security is an important part of PropertySphere.

The project incorporates:

- Scrypt password hashing.
- Token-based authentication.
- Refresh token management.
- Session revocation.
- Role-based access control.
- Resource ownership verification.
- Input validation.
- Login rate limiting.
- Private document access.
- Signed integration callbacks.
- Replay protection.
- Payment idempotency.
- Environment-based secret management.
- HTTPS support through deployment infrastructure.

Database and Redis services should not be directly exposed to the public internet.

---

## Testing

PropertySphere includes automated testing for application functionality and business rules.

### Testing Categories

- Backend unit testing.
- Database integration testing.
- Python analytics testing.
- Authentication testing.
- Authorization testing.
- Rental workflow testing.
- Payment integration testing.
- Document access testing.
- Backup archive testing.
- TypeScript type checking.
- Production build verification.
- Deployment health checks.

### Run Tests

```powershell
npm.cmd test
```

Run database integration tests:

```powershell
npm.cmd run test:db
```

Run TypeScript validation:

```powershell
npm.cmd run typecheck
```

Run Phase 6 tests:

```powershell
python scripts/test-phase6.py
```

### Reported Test Results

| Test Category | Result |
|---|---|
| Unit Tests | 13/13 Passed |
| Database Integration Tests | 17/17 Passed |
| Python Analytics Tests | 6/6 Passed |
| Backup Archive Tests | 2/2 Passed |
| TypeScript Validation | Passed |
| Production Build Verification | Passed |
| Phase 6 Local Web and API Checks | Passed |

The test counts are based on phase package verification reports. The local Phase 6 web and API verification was subsequently reported as successful.

---

## Docker Deployment

PropertySphere uses Docker Compose to manage its application services.

### Containerized Services

- Frontend application.
- Backend API.
- PostgreSQL database.
- Redis.
- Python analytics service.
- Background processing worker.
- Integration sandbox.

### Build Containers

```powershell
docker compose -f compose.yaml -f compose.phase5.yaml -f compose.phase6.yaml build
```

### Start Containers

```powershell
docker compose -f compose.yaml -f compose.phase5.yaml -f compose.phase6.yaml up -d
```

### Check Container Status

```powershell
docker compose -f compose.yaml -f compose.phase5.yaml -f compose.phase6.yaml ps
```

### View Logs

```powershell
docker compose -f compose.yaml -f compose.phase5.yaml -f compose.phase6.yaml logs --tail=100
```

### Stop Containers

```powershell
docker compose -f compose.yaml -f compose.phase5.yaml -f compose.phase6.yaml down
```

Database volumes should be preserved unless an intentional database reset is required.

---

## Public Deployment

PropertySphere supports public access through Cloudflare Tunnel.

After installing cloudflared and starting the application, use the supplied deployment sharing script:

```powershell
.\scripts\share-phase6.ps1
```

The public HTTPS URL can be used to demonstrate the application remotely after configuring the public application origin.

### Deployment Considerations

- The local application must remain running.
- The Cloudflare Tunnel process must remain active.
- Temporary tunnel URLs may change.
- The laptop must remain connected to the internet.
- Independent cloud hosting is required for continuous availability when the local machine is switched off.

Public Cloudflare connectivity is currently unverified.

---

## CI/CD Pipeline

GitHub Actions configuration is included to automate development quality checks.

The pipeline is intended to cover:

- Dependency installation.
- TypeScript validation.
- Backend tests.
- Python tests.
- Database integration tests.
- Application build verification.
- Docker image builds.
- Documentation verification.

```text
Developer Push
      |
      v
GitHub Actions
      |
      v
Install Dependencies
      |
      v
Type Checking
      |
      v
Automated Tests
      |
      v
Application Build
      |
      v
Docker Verification
      |
      v
Quality Gate Result
```

Remote CI execution status should be checked in the repository's Actions tab.

---

## Backup and Recovery

PropertySphere includes operational scripts for database backup and recovery verification.

### Create Backup

```powershell
python scripts/phase6.py backup
```

### Run Recovery Drill

```powershell
python scripts/phase6.py drill
```

### Run Incident Simulation

```powershell
python scripts/phase6.py incident
```

### Monitor Application

```powershell
python scripts/phase6.py monitor
```

Recovery drills are designed to validate restoration without overwriting the live database.

---

## Incident Management

The project includes incident handling and reliability workflows covering scenarios such as:

- Incorrect property availability.
- Duplicate rental applications.
- Overlapping lease agreements.
- Payment callback failures.
- Unauthorized document access.
- Database connectivity issues.
- Analytics service failures.
- Backup and restoration failures.

The objective is to identify failures, investigate their causes, restore service functionality and prevent regression through automated testing.

---

## Assessment Coverage

| Assessment | Implementation Area |
|---|---|
| 01 | Frontend development |
| 02 | Backend REST APIs |
| 03 | Relational database design |
| 04 | Authentication and authorization |
| 05 | Python analytics |
| 06 | Geographic property search |
| 07 | Rental lifecycle management |
| 08 | External integration sandbox |
| 09 | Docker containerization |
| 10 | Git and version control |
| 11 | CI/CD configuration |
| 12 | Automated workflow testing |
| 13 | API documentation |
| 14 | Application deployment |
| 15 | Incident simulation and recovery |

The project addresses the scope of all 15 assessment areas. Final assessment acceptance depends on the required execution evidence and evaluator review.

---

## Engineering Challenges

During the development of PropertySphere, I worked on several important software engineering challenges:

- Designing a complete rental lifecycle.
- Maintaining consistency between property availability and active leases.
- Preventing duplicate rental applications.
- Managing multiple user roles securely.
- Integrating Python analytics with a Node.js backend.
- Implementing geographic property search.
- Handling sandbox payment callbacks.
- Protecting private property documents.
- Containerizing multiple application services.
- Managing database migrations.
- Troubleshooting deployment and network connectivity.
- Designing backup and recovery workflows.

These challenges helped me improve my understanding of scalable backend architecture, full-stack integration, database transactions and application reliability.

---

## Project Status

| Component | Status |
|---|---|
| Project Foundation | Delivered |
| Authentication and Authorization | Delivered |
| Property Management | Delivered |
| Rental Lifecycle | Delivered |
| Frontend Dashboards | Delivered |
| Python Analytics | Delivered |
| Sandbox Integrations | Delivered |
| Docker Configuration | Delivered |
| CI/CD Configuration | Delivered |
| Local Web and API Verification | Passed |
| Backup and Recovery Tooling | Delivered |
| Project Documentation | Completed |
| Public Deployment Verification | Pending |
| Remote CI Verification | Unverified |

---

## Future Enhancements

- Real payment gateway integration.
- Production electronic signature integration.
- AI-powered property recommendations.
- Machine learning-based rental price prediction.
- Intelligent property valuation.
- AI-powered maintenance request classification.
- Property recommendation chatbot.
- Interactive map-based property discovery.
- Email and SMS notifications.
- Mobile application.
- Multi-organization property management.
- Advanced business intelligence dashboards.
- Cloud-based document storage.
- Independent cloud deployment.
- Advanced monitoring and alerting.

---

## Disclaimer

PropertySphere is an educational and portfolio project developed to demonstrate real-world software engineering concepts.

All demonstration properties, rental agreements, payments and electronic signatures are intended for testing purposes.

The platform does not process real financial transactions or create legally binding rental agreements.

---

## Author

**Prince Pandey**

B.Tech – Computer Science and Engineering (Artificial Intelligence)

Medi-Caps University, Indore

Interested in:

- Python Development
- Backend Engineering
- Full-Stack Development
- Artificial Intelligence and Machine Learning
- Database Management
- REST API Development
- Cloud Computing and DevOps

### Connect With Me

- GitHub: https://github.com/PrincePandey31
- Email: princepandey3890@gmail.com

---

## Repository

https://github.com/PrincePandey31/PropertySphere

---

## Acknowledgements

This project was developed as part of my practical learning in full-stack software development, backend architecture, Python analytics, database engineering and DevOps.

It reflects my efforts to understand how real-world business requirements can be transformed into structured, secure and maintainable software applications.

---

If you find this project useful, consider giving the repository a star.

**Developed by Prince Pandey**
