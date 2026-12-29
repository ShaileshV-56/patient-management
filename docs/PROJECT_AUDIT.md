# Project audit and implementation notes

This report describes the repository as checked out for this update. It separates code that exists from behavior that has been verified at runtime.

## What is already in the repository

| Area | Existing implementation |
|---|---|
| Services | API Gateway, Auth, Patient, Billing, Analytics, and Appointment Spring Boot services |
| Patient API | Create, update, delete, list, pagination, sorting, and name search |
| Demo data | Patient SQL inserts, appointment SQL inserts, and a seeded admin user |
| Authentication | Auth service login and JWT creation; the gateway validates tokens for patient and appointment routes |
| Service communication | Patient has a gRPC client for Billing and a Kafka producer; Analytics and Appointment have Kafka consumers |
| Cache and monitoring | Patient Redis caching and Actuator/Prometheus configuration; monitoring config is present |
| Tests | Service smoke tests and two integration test classes are present |

The presence of code or SQL does not by itself prove that the corresponding runtime communication or test succeeds.

## Gaps found

- The original checkout did not include a gateway Swagger UI, service list, or appointment docs route.
- Patient and Auth OpenAPI documents could publish internal Docker hostnames to browsers.
- Patient search matched names only.
- The gateway validated JWTs but did not enforce their role claim.
- Compose, a frontend, and GitHub Actions were missing even though the old README described them.
- There were no demo accounts for the three requested roles. Billing is a gRPC sample response service and does not persist billing records.
- Doctor access is read-only and previously could not be limited to assigned patients because the patient model had no doctor assignment.

## Changes in this update

- Added gateway Swagger UI for Patient, Auth, and Appointment, with gateway-relative v1 API paths and a JWT Authorize control.
- Added appointment gateway routes, OpenAPI support, and a real appointment creation endpoint.
- Added Admin, Doctor, and Receptionist role checks at the gateway and encoded demo accounts created on Auth startup.
- Expanded patient search to name or email, validated pagination/sort inputs, and cleared cached lists when patient data changes.
- Added consistent patient error responses and an H2-backed test profile.
- Added Compose, persistent data volumes, Prometheus scrape targets, a React UI, and a GitHub Actions CI workflow.
- Added doctor assignment for patients and appointments, staff access to the doctor directory, and doctor-scoped patient and appointment reads.
- Added a Docker Hub publish job for seven application images, tagged with `latest` and the source commit SHA.

## How to open Swagger

After the services are running, open `http://localhost:4004/swagger-ui.html`. Select Patient Service, Auth Service, or Appointment Service from the API dropdown. The OpenAPI JSON endpoints are `/api-docs/patients`, `/api-docs/auth`, and `/api-docs/appointments`.

Patient and appointment calls in Swagger use `/api/v1/...` through the gateway and require a valid JWT with a permitted role. Auth calls use `/auth`.

## Verification status

- The Compose configuration validates and all seven application images built.
- The frontend production build passed.
- Ten service tests passed: role policy (3), appointment scheduling (2), patient context and repository search (2), Auth JWT role claim (1), Billing context (1), and Analytics context (1).
- The full live integration suite passed: 6 tests, 0 failures. It covers login, JWT role lookup, patient retrieval, rate limiting, role denial, patient registration and email search, and appointment create/list.
- Runtime logs confirmed patient creation calls Billing over gRPC and that Analytics and Appointment consume patient-created Kafka events.
- Redis cache population was confirmed by the `patients::1-10-asc-name` cache key. Patient data row count remained 19 after restarting the patient database container, confirming the named volume persisted.
- All seven Prometheus targets reported `up`. The frontend, Grafana, gateway health endpoint, and all three gateway OpenAPI JSON endpoints responded successfully; Swagger UI redirected as expected.
- The stack is running under the separate `patient-management-upgrade` project name. The pre-existing demo stack and its volumes were left untouched.

During the assignment update, seven service unit and repository tests passed and the frontend production build and Compose configuration validation passed. The updated live integration suite and a rebuild of the running containers remain unverified: Docker Desktop stalled during both image build attempts, so both were stopped before replacing the running stack. The existing stack is still running the previous images; its Kafka container currently reports unhealthy.

GitHub Actions has not been run on GitHub because this environment cannot resolve `github.com`. Docker Hub publishing requires repository secrets `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN`; the workflow is ready to publish once those are configured and the changes reach the repository's `main` branch.
