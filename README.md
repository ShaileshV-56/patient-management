# MediFlow – Healthcare Management Platform

A full-stack clinic workflow demonstration built with React, Spring Boot microservices, PostgreSQL, Redis, Kafka, and gRPC. The project includes role-aware patient and appointment workflows, API documentation, observability, containerized local development, automated tests, and Docker Hub image publishing through GitHub Actions.

> This is a portfolio and learning project. Use synthetic data only; it is not a production-ready clinical system.

## Architecture

```mermaid
flowchart LR
    User[Browser / MediFlow React + TypeScript] -->|API Explorer and workflows| Gateway[Spring Cloud API Gateway]
    Gateway -->|JWT protected routes| Auth[Auth Service]
    Gateway --> Patient[Patient Service]
    Gateway --> Appointment[Appointment Service]
    Gateway -->|OpenAPI definitions| Docs[Swagger UI]
    Gateway -->|Admin JWT protected metrics query| Prom[Prometheus]
    User -. Admin-only embedded view .-> Grafana[Grafana read-only dashboard]

    Auth --> AuthDB[(Auth PostgreSQL)]
    Patient --> PatientDB[(Patient PostgreSQL)]
    Appointment --> ApptDB[(Appointment PostgreSQL)]
    Patient <--> Redis[(Redis cache and gateway rate-limit state)]

    Patient -->|gRPC billing account request| Billing[Billing Service]
    Patient -->|patient events| Kafka[(Kafka)]
    Kafka --> Analytics[Analytics Service]
    Kafka --> Appointment
    Kafka --> Billing

    Prom -->|scrapes Actuator metrics| Gateway
    Prom --> Auth
    Prom --> Patient
    Prom --> Appointment
    Prom --> Billing
    Prom --> Analytics
    Grafana[Grafana dashboards] --> Prom
```

## Services and components

| Component | What it does | Runtime port |
|---|---|---:|
| Frontend | React, TypeScript, and Vite app for role-aware sign-in, patient and appointment workflows, an in-app API Explorer, and an administrator monitoring page | 5173 (host) |
| API Gateway | Routes browser requests, validates JWT identity and roles, applies Redis-backed request limiting, serves Swagger UI, and protects the Prometheus query proxy for administrators | 4004 |
| Auth Service | Login, registration, JWT issuance/identity validation, role lookup, and doctor directory | 4005 |
| Patient Service | Patient CRUD, search, pagination, sorting, Redis caching, patient events, and gRPC billing integration | 4000 |
| Appointment Service | Appointment scheduling and lookup; consumes patient events | 4006 |
| Billing Service | gRPC billing-account endpoint and Kafka event consumer; demo billing behavior does not persist billing records | 4001 (HTTP), 9001 (gRPC) |
| Analytics Service | Consumes patient events from Kafka and records demo analytics output | 4002 |
| PostgreSQL | Separate databases for auth, patient, and appointment data | 5432 (container network) |
| Redis | Patient response cache and API Gateway rate-limit counters | 6379 |
| Kafka | Asynchronous event transport between services | 9092 |
| Prometheus | Scrapes itself and the six Spring services through Actuator; dashboard queries can be made through the admin-protected gateway proxy | 9090 (localhost only) |
| Grafana | Provisioned Prometheus datasource and MediFlow overview dashboard, embedded read-only in the admin monitoring page | 3001 (localhost only) |

## Backend behavior

### Security and roles

The gateway validates bearer tokens with the Auth Service and applies role rules to protected endpoints. It removes untrusted identity headers from incoming requests and forwards the verified user identity and role to downstream services. Registration creates the basic `USER` role; callers cannot select a privileged role in the registration payload.

| Action | Admin | Doctor | Receptionist |
|---|---:|---:|---:|
| View patients and appointments | Yes | Yes (assigned records) | Yes |
| Register a patient | Yes | No | Yes |
| Schedule an appointment | Yes | No | Yes |
| Update or delete a patient | Yes | No | No |
| Assign a doctor | Yes | No | Yes |

Demo accounts are initialized by the Auth Service. Use `admin@clinic.demo`, `doctor@clinic.demo`, or `receptionist@clinic.demo`; the password is the value you set for `DEMO_USER_PASSWORD` in `.env`.

### Cache, rate limiting, retries, and circuit breaker

- **Redis cache:** Patient list results without a search term are cached by the Patient Service. Patient create, update, and delete operations evict the patient cache.
- **Rate limiting:** The API Gateway uses Spring Cloud Gateway's Redis `RequestRateLimiter`, keyed by client IP. The configured replenishment rate is 2 requests per second with a burst capacity of 10. Redis must be reachable for this filter.
- **Billing resilience:** Patient Service calls Billing over gRPC with Resilience4j retry and circuit-breaker policies. The retry policy allows 2 attempts with a 500 ms wait. The circuit breaker uses a 10-call sliding window, opens at a 50% failure rate after at least 5 calls, waits 10 seconds before half-open, and permits 3 trial calls. Its fallback returns a `PENDING` billing status and publishes a billing-account event to Kafka.
- **Persistence:** Auth, Patient, and Appointment each use their own PostgreSQL database and named Compose volume.

### Events and service communication

Patient creation calls Billing synchronously over gRPC. Patient Service also publishes patient-created and patient-updated events to Kafka. Analytics and Appointment consume patient events; Billing is configured as a Kafka consumer for billing events.

## In-app API Explorer and monitoring

After sign-in, **API Explorer** is available in the MediFlow navigation. It documents Auth, Patient, Appointment, and monitoring routes with descriptions, role requirements, request examples, and a response panel. **Send request** uses the current session token; backend role rules still apply, so an operation outside the signed-in role returns `403 Forbidden`. The request body and path are editable for trying valid IDs and data. Write and delete calls affect the local project data.

The API Explorer lists the Prometheus query as `GET /admin/monitoring/prometheus/api/v1/query?query=up`. The API Gateway validates the bearer token and allows this monitoring proxy only for the `ADMIN` role. It returns the Prometheus `up` vector used by the in-app service health list.

The full Swagger UI is still available at `http://localhost:4004/swagger-ui.html` for the complete OpenAPI schemas. It combines Patient, Auth, and Appointment definitions:

| OpenAPI document | URL |
|---|---|
| Patient Service | `http://localhost:4004/api-docs/patients` |
| Auth Service | `http://localhost:4004/api-docs/auth` |
| Appointment Service | `http://localhost:4004/api-docs/appointments` |

Use the **Authorize** control in Swagger UI to enter `Bearer <JWT>` for protected endpoints. Sign in first through the Auth API to obtain a token. The main versioned API paths include `/api/v1/patients` and `/api/v1/appointments`.

| Tool | URL | Notes |
|---|---|---|
| Prometheus | `http://localhost:9090` | Optional direct local view. Check **Status → Targets**; Spring services expose `/actuator/prometheus`. The host port binds to localhost. |
| Grafana | `http://localhost:3001` | Optional full local UI for dashboard administration. The Prometheus data source and MediFlow overview dashboard are provisioned from `monitoring/grafana/`. Initial Grafana admin credentials are `admin` / `admin`; change them before sharing the host. |

Prometheus is configured in `monitoring/prometheus.yml` with a 15-second scrape interval. Grafana dashboard provisioning lives in `monitoring/grafana/`. The MediFlow Monitoring page embeds the read-only dashboard and lists live scrape target states; a Grafana admin login is still needed to edit dashboards. Prometheus and Grafana data use named Compose volumes.

Only Admin accounts see **Monitoring** in the app navigation. Grafana anonymous access is configured as a read-only Viewer so the local dashboard can render in the app; the Prometheus and Grafana host ports bind to localhost. The basic `USER` role is not linked to a patient profile in this demo, so it receives an explanation instead of patient records.

## Run locally with Docker Compose

### Prerequisites

- Docker Desktop with Docker Compose v2
- Git (if cloning the repository)

### 1. Configure environment variables

From the repository root, create your private local `.env` file:

```powershell
Copy-Item .env.example .env
```

Set `DATABASE_PASSWORD`, `DEMO_USER_PASSWORD`, and `JWT_SECRET` in `.env`. Keep `.env` private and do not commit it. Generate a JWT secret in PowerShell with:

```powershell
$bytes = New-Object byte[] 48
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

Use the output as `JWT_SECRET`. Keep the port and frontend URL values from `.env.example` unless you need to avoid a host-port conflict. If you change `GATEWAY_PORT`, update `VITE_API_BASE_URL` to the same port; if you change `GRAFANA_PORT`, update `VITE_GRAFANA_URL`. These frontend URLs are embedded at image build time.

### 2. Build and start the stack

Run from the directory containing `compose.yaml`:

```powershell
docker compose -p patient-management-upgrade up --build -d
docker compose -p patient-management-upgrade ps
```

The databases, Redis, and Kafka have health checks; application containers start after their required infrastructure is available. Allow a short time for the Spring services to finish booting.

### 3. Open the app and tools

- Frontend: `http://localhost:5173`
- Swagger UI: `http://localhost:4004/swagger-ui.html`
- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3001`

### 4. View logs or stop the stack

```powershell
docker compose -p patient-management-upgrade logs -f api-gateway auth-service patient-service appointment-service billing-service analytics-service
docker compose -p patient-management-upgrade down
```

`docker compose down` keeps named data volumes. To remove the local databases and monitoring data as well, `docker compose down -v` removes the volumes and their contents.

After changing only the frontend, gateway, or monitoring configuration, update the existing project without building every backend service:

```powershell
docker compose -p patient-management-upgrade build api-gateway frontend
docker compose -p patient-management-upgrade up -d --no-deps api-gateway frontend prometheus grafana
```

Keep using the same Compose project name (`patient-management-upgrade`) so you update the existing stack and avoid port conflicts with a second frontend container.

## Example patient API requests

After signing in, use **API Explorer** to send this request with your session, or use Swagger's **Authorize** control with a JWT. Patient listing supports pagination, sorting, and search:

```http
GET http://localhost:4004/api/v1/patients?page=1&size=10&sort=asc&sortField=name
Authorization: Bearer <JWT>
```

Search examples:

```text
GET /api/v1/patients?searchValue=jane
GET /api/v1/patients?searchValue=example.com
```

Supported sort fields are `name`, `email`, `date_of_birth`, and `registered_date`. Pages start at 1 and page size is limited to 100.

## Testing and CI/CD

Each Spring service has a Maven project. Run its unit tests from the service directory:

```powershell
mvn test
```

The integration suite expects the Compose stack to be running. With the default gateway port:

```powershell
mvn -f integration-tests/pom.xml "-Dgateway.base-url=http://localhost:4004" test
```

The GitHub Actions workflow in `.github/workflows/ci.yml` runs the service test matrix, builds the React frontend, builds Docker images, starts the Compose stack for gateway integration tests, and publishes seven images to Docker Hub on pushes to `main` after checks pass. Publishing requires repository secrets named `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`; use a Docker Hub access token with push permission. Images are tagged `latest` and with the commit SHA.

For local Compose builds, images use the local names by default. To pull images from a Docker Hub account instead, set `DOCKERHUB_USERNAME` and `IMAGE_TAG` in `.env` to the account and desired tag.

## Frontend development

The frontend is a React 18, TypeScript, Vite, and Tailwind CSS app. To run its dev server separately:

```powershell
cd frontend
npm install
npm run dev
```

The dev server uses the configured `VITE_API_BASE_URL` (default `http://localhost:4004`) to reach the gateway.

## Repository map

```text
api-gateway/          Spring Cloud Gateway, JWT/role filters, Swagger UI, rate limiting
auth-service/         Login, registration, JWT, roles, doctor directory
patient-service/      Patient APIs, PostgreSQL, Redis cache, Kafka, gRPC, Resilience4j
appointment-service/  Appointment APIs, PostgreSQL, Kafka consumer
billing-service/      Billing gRPC endpoint and Kafka consumer
analytics-service/    Kafka analytics consumer
frontend/             React + TypeScript app, API Explorer, role-aware workflows, monitoring view
integration-tests/    End-to-end tests against the running gateway/Compose stack
monitoring/           Prometheus scrape config, Grafana datasource and dashboard provisioning
.github/workflows/    CI, integration, Docker build, and Docker Hub publishing
compose.yaml          Full local application and infrastructure stack
```
