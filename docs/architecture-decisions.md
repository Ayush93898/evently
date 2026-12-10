# EVENTLY — Architecture Decision Records (ADRs)

## ADR-001: Modular Monolith in npm Workspaces
- **Decision**: Organize `client/` and `server/` in a single npm-workspaces monorepo and serve `client/dist` from Express in production.
- **Rationale**: Simplifies local development, CI/CD, and Render single-origin deployment while preserving strict TypeScript boundaries between frontend and backend. Avoids unnecessary microservices, Redis, or Kafka overhead.

## ADR-002: HttpOnly Cookie JWT Authentication + Origin CSRF Check
- **Decision**: Store signed JWTs exclusively in `HttpOnly` cookies (`SameSite=Lax`, `Secure` in production) and validate `Origin`/`Referer` on state-changing `/api` requests.
- **Rationale**: Protects session tokens from XSS exfiltration (`localStorage` is never used) while mitigating cross-site request forgery without brittle client-side token management.

## ADR-003: Integer Paise Pricing & Booking Price Snapshots
- **Decision**: Store all monetary values as integer paise (`ticketPricePaise`, `ticketPriceAtBookingPaise`, `totalPricePaise`).
- **Rationale**: Eliminates IEEE-754 floating-point rounding drift and ensures historical bookings remain accurate even if an admin edits the event's ticket price later.

## ADR-004: MongoDB Replica-Set Transactions with Transient Conflict Retries
- **Decision**: Wrap seat decrement + booking creation and booking cancellation + seat restoration inside MongoDB multi-document transactions (`runInTransaction`) with automatic retry on `WriteConflict` (code 112) and `TransientTransactionError`.
- **Rationale**: Guarantees atomic all-or-nothing updates under high concurrency so `availableSeats` can never become negative and cancelled seats are restored exactly once.

## ADR-005: Pure-JS `bcryptjs` over Native `bcrypt`
- **Decision**: Use `bcryptjs` for password hashing instead of native C++ `bcrypt`.
- **Rationale**: Uses standard bcrypt hashes with identical security semantics while avoiding native `node-gyp` / N-API binary mismatches across Linux containers and CI runners.

## ADR-006: Soft-Archival (`deletedAt`) with Confirmed-Booking Conflict Guard
- **Decision**: Never permanently delete events; soft-archive via `deletedAt`, and reject archive or date-change requests with `409 Conflict` when confirmed bookings exist.
- **Rationale**: Preserves referential integrity for historical booking records and protects attendees from silent event deletion or date changes.
