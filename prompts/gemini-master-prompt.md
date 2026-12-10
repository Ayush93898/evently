# EVENTLY — Master Implementation Specification (Prompt Summary)

## Objective
Turn the finalized **EVENTLY — Midnight Editorial** UI design export (`event3.zip`) into a complete, production-quality, full-stack Event Ticket Booking System using an npm-workspaces monorepo (`client/` and `server/`).

## Key Requirements Captured
1. **Design Fidelity**: Preserve Midnight Editorial surfaces (`#111318`, `#1A1B21`, `#1E1F25`, `#282A2F`), accents (`#7C3AED`, `#D2BBFF`, `#4CD7F6`), typography (Space Grotesk, Inter, Space Mono with `tabular-nums`), responsive desktop/tablet/mobile layouts, and all 8 booking panel states without iframes or dev-only preview toggles.
2. **Backend Architecture**: Node.js, Express.js, TypeScript (strict), MongoDB + Mongoose, `HttpOnly` JWT cookies, bcrypt password hashing, Zod validation, Helmet, CORS, CSRF origin checks, rate limiting, Swagger/OpenAPI (`/api/docs`), and env-driven idempotent admin seeding.
3. **Domain & Concurrency Invariants**:
   - Integer paise pricing with backend-calculated totals and booking price snapshots.
   - MongoDB replica-set transactions with atomic conditional seat updates and rollback safety for booking and cancellation.
   - Generic event edit never modifies seats; dedicated `add-seats` endpoint; `409 Conflict` when archiving or changing dates on events with confirmed bookings.
4. **Testing & Delivery**:
   - Backend TDD with >=80% overall coverage and >=90% critical module coverage, plus real database concurrency tests.
   - Frontend Vitest + React Testing Library unit/component tests.
   - Playwright E2E suite covering all 16 user/admin journeys and genuine desktop/mobile screenshots.
   - Documentation, GitHub Actions CI, Docker Compose, and Render + MongoDB Atlas deployment readiness.
