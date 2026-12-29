# Patient Management System

A small Spring Boot microservices project for managing patient records and appointments. The React frontend is a demonstration client for the APIs; the gateway and services own the access rules and data.

## Services

| Service | Responsibility |
|---|---|
| API Gateway | Browser entry point, routing, JWT role checks, rate limiting, and Swagger UI |
| Auth Service | Login, registration, JWT creation, and role lookup |
| Patient Service | Patient records, search, pagination, sorting, PostgreSQL, and Redis cache |
| Appointment Service | Appointment search and scheduling, PostgreSQL, and patient event cache |
| Billing Service | Handles the billing account gRPC call; the current demo returns a sample response and does not persist billing records |
| Analytics Service | Logs patient events received from Kafka |

```mermaid
flowchart LR
    Browser[React browser app] --> Gateway[API Gateway]
    Gateway --> Auth[Auth Service]
    Gateway --> Patient[Patient Service]
    Gateway --> Appointment[Appointment Service]
    Patient -- gRPC --> Billing[Billing Service]
    Patient -- patient events --> Kafka[(Kafka)]
    Kafka --> Analytics[Analytics Service]
    Kafka --> Appointment
    Patient --> Redis[(Redis)]
    Patient --> PatientDB[(Patient PostgreSQL)]
    Auth --> AuthDB[(Auth PostgreSQL)]
    Appointment --> AppointmentDB[(Appointment PostgreSQL)]
```

## Run locally with Docker Compose

1. Copy `.env.example` to `.env`.
2. Set `DATABASE_PASSWORD`, `DEMO_USER_PASSWORD`, and `JWT_SECRET` in `.env`. Use unique local passwords. To generate a suitable JWT key in PowerShell:

```powershell
$bytes = New-Object byte[] 32
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

Paste the output into `JWT_SECRET`. It must decode to at least 32 random bytes. Compose requires all three values to be set before startup.
3. From the repository root, run:

```bash
docker compose up --build -d
```

If a default host port is already in use, change the matching port entry in `.env`. For a gateway moved to port `4404`, also set `VITE_API_BASE_URL=http://localhost:4404`.

To see service status and logs:

```bash
docker compose ps
docker compose logs -f api-gateway patient-service billing-service analytics-service
```

Stop the services with `docker compose down`. This keeps the named database and broker volumes. Do not add `-v` if you want to keep that data.

## Open the application

| URL | Purpose |
|---|---|
| `http://localhost:5173` | React demonstration app |
| `http://localhost:4004/swagger-ui.html` | Swagger UI for Patient, Auth, and Appointment APIs |
| `http://localhost:4004/api-docs/patients` | Patient OpenAPI JSON through the gateway |
| `http://localhost:4004/api-docs/auth` | Auth OpenAPI JSON through the gateway |
| `http://localhost:4004/api-docs/appointments` | Appointment OpenAPI JSON through the gateway |
| `http://localhost:9090` | Prometheus |
| `http://localhost:3001` | Grafana (`admin` / `admin` unless changed on first start) |

The versioned patient and appointment routes use `/api/v1/patients` and `/api/v1/appointments`. The previous `/api/patients` and `/api/appointments` routes remain available.

## Demo sign-in

The Auth Service creates these role accounts when it starts. Set `DEMO_USER_PASSWORD` in your local `.env`; the same value is the password for each demo role:

| Role | Email |
|---|---|
| Admin | `admin@clinic.demo` |
| Doctor | `doctor@clinic.demo` |
| Receptionist | `receptionist@clinic.demo` |

Generate a JWT key with `openssl rand -base64 48`, and set it along with a unique `DATABASE_PASSWORD` and `DEMO_USER_PASSWORD` in `.env`. The checked-in `.env.example` leaves these values blank intentionally.

The gateway enforces these simple rules:

| Action | Admin | Doctor | Receptionist |
|---|---:|---:|---:|
| View patients and appointments | Yes | Yes | Yes |
| Register patient | Yes | No | Yes |
| Schedule appointment | Yes | No | Yes |
| Update or delete patient | Yes | No | No |

Admin and Receptionist can assign a doctor when registering a patient. Doctor accounts only see patients assigned to their account and appointments assigned to them. Registration is always assigned the basic `USER` role; clients cannot choose their role in the registration request.

## Docker Hub publishing

GitHub Actions publishes seven images on pushes to `main` after the Docker build and integration jobs pass. Add repository secrets named `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` (a Docker Hub access token with push permission) before pushing. Images are tagged `latest` and with the commit SHA as `patient-management-<service>` under that Docker Hub account. For a local Compose build, set `DOCKERHUB_USERNAME` and `IMAGE_TAG` in `.env`; the defaults use local image names.

## Patient API examples

List records with pagination and sorting:

```text
GET /api/v1/patients?page=1&size=10&sort=asc&sortField=name
```

Search by a partial name or email with the same parameter:

```text
GET /api/v1/patients?searchValue=jane
GET /api/v1/patients?searchValue=example.com
```

Supported sort fields are `name`, `email`, `date_of_birth`, and `registered_date`. Page starts at 1 and page size is limited to 100.

## Communication and monitoring

- Patient Service calls Billing Service synchronously over gRPC when a patient is created.
- Patient Service publishes patient-created and patient-updated events to Kafka. Analytics and Appointment consume patient events.
- Patient list responses without a search term use Redis caching. Patient writes clear this cache.
- Prometheus scrapes each Spring service's `/actuator/prometheus` endpoint.

Container startup confirms infrastructure is available; it does not alone prove each flow worked. For gRPC and Kafka, create a patient and inspect logs for Patient, Billing, Analytics, and Appointment services.

## Build and tests

Each service has its own Maven project. Run tests from a service directory:

```bash
mvn test
```

The patient context test uses an in-memory H2 database. The integration tests expect the Compose stack to be running. The default gateway URL is `http://localhost:4004`; change it if you changed `GATEWAY_PORT`:

```bash
mvn -f integration-tests/pom.xml "-Dgateway.base-url=http://localhost:4004" test
```

GitHub Actions runs service tests, type-checks/builds the frontend, and builds all Compose images. It does not publish images or deploy them.

## Frontend

The frontend uses React, TypeScript, Vite, and Tailwind CSS. It provides sign-in, patient search and registration, appointment search and scheduling, and a plain-language architecture view. It reads live API responses and displays backend errors; it does not invent records or success results.

For local frontend development outside Docker:

```bash
cd frontend
npm install
npm run dev
```

The dev server uses `http://localhost:4004` as its API by default.
