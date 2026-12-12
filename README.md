# EVENTLY — Event Ticket Booking System

**EVENTLY** is a production-oriented, full-stack Event Ticket Booking System built as a modular monolith in TypeScript (React + Express + MongoDB), preserving the **Midnight Editorial** visual design system across desktop, tablet, and mobile viewports.

![EVENTLY Home Desktop](docs/screenshots/home-desktop.png)

## Key Features

- **Midnight Editorial UI**: Deep charcoal surfaces (`#111318`–`#282A2F`), electric violet (`#7C3AED`, `#D2BBFF`), restrained cyan (`#4CD7F6`), Space Grotesk / Inter / Space Mono typography, `tabular-nums`, and responsive layouts verified at `1440×900` and `390×844`.
- **Secure Authentication & Fail-Closed Admin Seeding**: `bcryptjs` password hashing, `HttpOnly` JWT cookies (`SameSite=Lax`, `Secure` in production — never `localStorage`), CSRF Origin validation, Helmet, and rate limiting. Public sign-ups always receive `role: 'user'`; admins are provisioned via an environment-driven seeder that requires a strong non-placeholder password, stays idempotent for existing admins, and refuses to promote existing normal users (`AdminSeedConflictError`).
- **Transactional Ticket Booking, Idempotency & Concurrency Safety**: MongoDB replica-set multi-document transactions (`session.withTransaction` with `snapshot` read concern and `majority` write concern) retry only on retryable `TransientTransactionError` / `WriteConflict` (never blindly re-running on `UnknownTransactionCommitResult`). End-to-end `Idempotency-Key` support (React frontend header + partial unique MongoDB index + post-commit reconciliation) guarantees at-most-once booking creation and atomic cancellation.
- **Transactional Event Lifecycle Coordination**: `archiveEvent` and `updateEvent` (date changes) run inside MongoDB transactions that acquire a write lock on the `Event` document and verify zero confirmed bookings atomically, preventing concurrent booking vs. archive/date-change races.
- **Integer Paise Pricing & Booking Snapshots**: All prices are stored as integer paise (`ticketPricePaise`), totals are computed strictly on the server, and bookings snapshot `ticketPriceAtBookingPaise` so historical receipts remain immutable.
- **Interactive API Docs**: OpenAPI 3.0.3 Swagger UI served at `/api/docs` (JSON at `/api/docs.json`).

## Screenshots

| Desktop — Event Details & Booking | Desktop — Admin Console | Mobile — Home (`390px`) |
| :---: | :---: | :---: |
| ![Event Details](docs/screenshots/event-details-desktop.png) | ![Admin Console](docs/screenshots/admin-desktop.png) | ![Home Mobile](docs/screenshots/home-mobile.png) |

Additional captured screenshots live in [`docs/screenshots/`](docs/screenshots/).

## Tech Stack

- **Frontend (`client/`)**: React 18, TypeScript (strict), Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Lucide React, Vitest, React Testing Library.
- **Backend (`server/`)**: Node.js, Express.js, TypeScript (strict), MongoDB, Mongoose, JWT (`HttpOnly` cookie), `bcryptjs`, Zod, Helmet, `express-rate-limit`, `cookie-parser`, Swagger UI, Jest, Supertest, `mongodb-memory-server`.
- **E2E & Tooling**: Playwright, npm workspaces, ESLint, Prettier, Docker Compose, GitHub Actions CI.

## Project Structure

```text
evently/
├── client/          # React + Vite + Tailwind Midnight Editorial SPA & Vitest suites
├── server/          # Express + Mongoose modular monolith, seeders, Jest/Supertest/concurrency tests
├── e2e/              # Playwright E2E suite & screenshot verification
├── docs/             # System design, DB design, API contract, TDD plan, ADRs, test report, screenshots
├── prompts/          # AI workflow & prompt documentation
├── .github/workflows/ci.yml
└── docker-compose.yml
```

## Local Setup & Running

### 1. Prerequisites

- Node.js 18+ (Node 20 recommended) and npm 9+
- Docker (for local MongoDB replica set via `docker-compose.yml`) or a MongoDB Atlas URI

### 2. Environment Variables

Copy `.env.example` to `.env` at the monorepo root (`server/src/config/env.ts` resolves the root `.env` relative to the config module location so both `npm run dev` and `--workspace=server` commands load it reliably):

```bash
cp .env.example .env
```

**Important — Configure Unique Secrets Before Starting:**

`.env.example` intentionally leaves `JWT_SECRET=` and `ADMIN_PASSWORD=` **blank** so the application and admin seeder cannot accidentally run with known sample credentials. Before starting the server or running `seed:admin`, open `.env` and set both values:

```bash
# Generate a unique 64-character hex JWT secret
openssl rand -hex 32
```

Required variables:

- `MONGODB_URI`: MongoDB replica-set connection string (replica set required for ACID transactions).
- `JWT_SECRET`: Unique cryptographically random secret (minimum 32 characters required in production; recognizable placeholder strings such as `replace-with` / `change-me` and development-only fallbacks are rejected in production).
- `CLIENT_ORIGIN`: Allowed frontend origin (e.g., `http://localhost:5173` in development or your Render URL in production).
- `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`: Used only by the environment-driven admin seeder (`npm run seed:admin --workspace=server`). `ADMIN_PASSWORD` must be a unique strong password (at least 12 characters including uppercase, lowercase, number, and special character; placeholder and weak default passwords are rejected).

### 3. Install, Seed & Run

```bash
npm ci

# Start local MongoDB replica set (optional if using MongoDB Atlas)
docker compose up -d

# Seed admin and sample Indian events (both operations are idempotent)
npm run seed:admin --workspace=server
npm run seed:events --workspace=server

# Run frontend and backend in development
npm run dev
```

- Frontend dev server: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/v1`
- Swagger UI: `http://localhost:5000/api/docs`

## Testing & Quality Gates

The backend and E2E suites use isolated MongoDB replica-set test environments. The following commands are used for verification:

```bash
npm run format:check          # Prettier formatting check
npm run lint                  # ESLint across client and server
npm run typecheck             # Strict tsc --noEmit for client and server
npm run test:server:coverage  # 39 backend tests (91.37% Stmts / 92.54% Lines)
npm run test:client           # 15 Vitest + React Testing Library tests
npm run build                 # Production client (Vite) + server (tsc) build
```

Playwright E2E tests were successfully run locally using Chromium:

```powershell
$env:E2E_BROWSER="chromium"
npm run test:e2e
```

The verified E2E run passed all 4 Playwright tests and captured 10 screenshots. The suite covers 16 user/admin journeys.

See [`docs/test-report.md`](docs/test-report.md) for detailed coverage tables, concurrency tests, and verification results.

## Production Deployment (Render + MongoDB Atlas)

EVENTLY is configured for **single-origin deployment** on Render:

1. Provision a MongoDB Atlas cluster (replica set enabled by default) and copy its connection string into `MONGODB_URI`.
2. Create a Render Web Service pointing to this repository:
   - **Build Command**: `npm ci && npm run build`
   - **Start Command**: `npm start --workspace=server`
3. Configure environment variables (`NODE_ENV=production`, `MONGODB_URI`, a freshly generated 32+ character `JWT_SECRET`, `CLIENT_ORIGIN=https://<your-render-service>.onrender.com`, `ADMIN_NAME`, `ADMIN_EMAIL`, and a unique strong `ADMIN_PASSWORD`).
4. Run the idempotent seeders once via Render Shell:
   `npm run seed:admin --workspace=server && npm run seed:events --workspace=server`.

## Documentation Index

- [System Design](docs/system-design.md)
- [Database Design](docs/database-design.md)
- [API Contract](docs/api-contract.md)
- [TDD Test Plan](docs/tdd-test-plan.md)
- [Architecture Decisions (ADRs)](docs/architecture-decisions.md)
- [Test & Coverage Report](docs/test-report.md)
- [Implementation Status](docs/IMPLEMENTATION_STATUS.md)

## Known Limitations

- **Live Cloud Deployment**: The application has not been deployed to a live Render/MongoDB Atlas environment. The production build, single-origin Express hosting configuration, and CI pipeline have been verified; live deployment remains optional.
- **External Image URLs**: Seeded events reuse the curated URLs from the provided design export. If an environment blocks external image hosts, `EventImage` renders Midnight Editorial category-tinted fallback artwork automatically.

## My AI Usage

AI tools were used for different parts of the EVENTLY development workflow:

- **Google Stitch — UI/UX Design**: Used to generate the initial user interface, screen layouts, and visual design direction for EVENTLY.
- **ChatGPT — Prompt Engineering & System Design**: Used for prompt creation and refinement, system design, architecture planning, and technical decision-making.
- **Google Gemini — Full-Stack Implementation**: Used for application implementation, coding, debugging, test development, and resolving issues identified during development and verification.


### GitHub Contributor Attribution Note

You may notice a second contributor listed as `ai — Andrey Sitnik` in the GitHub contributor section. This is due to GitHub associating the email address used in the AI co-author commit trailers (`AI@users.noreply.github.com`) with an existing GitHub account.

This is an email attribution mapping issue, not an indication that Andrey Sitnik contributed to or authored this project. The AI co-author trailers were retained to comply with the assessment's AI attribution requirements.


### Verification & Human Review

AI-assisted output was reviewed and validated through local execution and testing. Verification included:

- 39 backend tests across 8 test suites.
- 15 frontend tests across 4 test files.
- 4 Playwright end-to-end tests, successfully executed using Chromium.
- TypeScript type checks for both client and server.
- ESLint and Prettier checks.
- Production build verification.
- Manual verification of authentication, event management, booking, cancellation, and seat availability.

Detailed results are documented in [`docs/test-report.md`](docs/test-report.md).

### Attribution & Prompt History

AI-assisted implementation commits include the assessment-required Git trailer:

`Co-authored-by: Gemini <AI@users.noreply.github.com>`

The contributions of Google Stitch and ChatGPT are documented separately. Available conversation references and the original UI-generation prompt are maintained in the [`prompts/`](prompts/) directory.

## System Architecture

The following diagram illustrates EVENTLY's frontend structure, client-side
services, backend layers, and data flow.

![EVENTLY System Architecture](docs/architecture/evently-architecture.png)