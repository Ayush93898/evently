# EVENTLY — Event Ticket Booking System

**EVENTLY** is a production-quality, full-stack Event Ticket Booking System built as a modular monolith in TypeScript (React + Express + MongoDB), preserving the **Midnight Editorial** visual design system across desktop, tablet, and mobile viewports.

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
├── e2e/             # Playwright 4-test isolated E2E suite & screenshot verification
├── docs/            # System design, DB design, API contract, TDD plan, ADRs, test report, screenshots
├── prompts/         # AI workflow & prompt documentation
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
- `MONGODB_URI`: MongoDB replica-set connection string (replica set required for ACID transactions)
- `JWT_SECRET`: Unique cryptographically random secret (minimum 32 characters required in production; recognizable placeholder strings such as `replace-with` / `change-me` and development-only fallbacks are rejected in production)
- `CLIENT_ORIGIN`: Allowed frontend origin (e.g., `http://localhost:5173` in dev or your Render URL in prod)
- `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`: Used only by the environment-driven admin seeder (`npm run seed:admin --workspace=server`). `ADMIN_PASSWORD` must be a unique strong password (at least 12 characters including uppercase, lowercase, number, and special character; placeholder and weak default passwords are rejected).

### 3. Install, Seed & Run
```bash
npm ci

# Start local MongoDB replica set (optional if using MongoDB Atlas)
docker compose up -d

# Seed admin (from root .env after setting ADMIN_PASSWORD) and sample Indian events (both idempotent)
npm run seed:admin --workspace=server
npm run seed:events --workspace=server

# Run frontend and backend in development
npm run dev
```
- Frontend dev server: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/v1`
- Swagger UI: `http://localhost:5000/api/docs`

## Testing & Quality Gates
All test suites run self-contained (backend & E2E suites spin up an isolated `MongoMemoryReplSet` automatically):
```bash
npm run format:check          # Prettier formatting check
npm run lint                  # ESLint across client and server
npm run typecheck             # Strict tsc --noEmit for client and server
npm run test:server:coverage  # 39 Jest + Supertest + real concurrency tests (91.37% Stmts / 92.54% Lines)
npm run test:client           # 15 Vitest + React Testing Library tests
npm run build                 # Production client (Vite) + server (tsc) build
npm run test:e2e              # 4 isolated Playwright E2E tests (all 16 user/admin journeys + 10 screenshots)
```
See [`docs/test-report.md`](docs/test-report.md) for full verified coverage tables and concurrency test details.

## Production Deployment (Render + MongoDB Atlas)
EVENTLY is configured for **single-origin deployment** on Render:
1. Provision a MongoDB Atlas cluster (replica set enabled by default) and copy its connection string into `MONGODB_URI`.
2. Create a Render Web Service pointing to this repository:
   - **Build Command**: `npm ci && npm run build`
   - **Start Command**: `npm start --workspace=server`
3. Configure environment variables (`NODE_ENV=production`, `MONGODB_URI`, a freshly generated 32+ char `JWT_SECRET`, `CLIENT_ORIGIN=https://<your-render-service>.onrender.com`, `ADMIN_NAME`, `ADMIN_EMAIL`, and a unique strong `ADMIN_PASSWORD`).
4. Run the idempotent seeders once via Render Shell (`npm run seed:admin --workspace=server && npm run seed:events --workspace=server`).

## Documentation Index
- [System Design](docs/system-design.md)
- [Database Design](docs/database-design.md)
- [API Contract](docs/api-contract.md)
- [TDD Test Plan](docs/tdd-test-plan.md)
- [Architecture Decisions (ADRs)](docs/architecture-decisions.md)
- [Test & Coverage Report](docs/test-report.md)
- [Implementation Status](docs/IMPLEMENTATION_STATUS.md)

## Known Limitations
- **Live Cloud Deployment**: Not deployed from this sandbox because external Render and MongoDB Atlas credentials are not present; the production build, single-origin Express hosting, and CI pipeline are verified locally and ready to deploy.
- **External Image URLs**: Seeded events reuse the curated URLs from the provided design export; if an environment blocks external image hosts, `EventImage` renders Midnight Editorial category-tinted fallback artwork automatically.

## My AI Usage
- **AI Assistant Used**: Gemini was used as an AI pair-programmer for architecture scaffolding, TDD test creation, backend/frontend implementation, security/concurrency remediation, Playwright E2E verification, and technical documentation.
- **Verification & Controls**: Every generated module was verified against real automated tests (Jest + Supertest + MongoDB replica-set concurrency tests, Vitest + React Testing Library, and Playwright E2E tests), strict TypeScript checks, ESLint, Prettier, and visual screenshot inspection rather than accepted blindly.
- **Attribution**: All AI-assisted commits carry the `AI-Co-authored-by: Gemini` Git trailer, and prompt summaries are documented in [`prompts/`](prompts/).
