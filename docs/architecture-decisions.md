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

## ADR-004: Safe MongoDB Transaction Retries & Booking Idempotency
- **Decision**: Centralize multi-document transactions in `server/src/database/transaction.ts` using `session.withTransaction` (`snapshot` read concern, `majority` write concern). Outer retries occur **only** on `TransientTransactionError` / `WriteConflict` (code `112`), never on `UnknownTransactionCommitResult`. Support optional `Idempotency-Key` on `POST /api/v1/events/:eventId/book` backed by a partial unique index on `{ userId, eventId, idempotencyKey }`.
- **Rationale**: Re-running an entire booking callback on `UnknownTransactionCommitResult` risks double-booking if the original commit succeeded on the server. Combining driver-managed commit retries with client idempotency keys and read-only reconciliation guarantees at-most-once booking creation.

## ADR-005: Transactional Coordination of Event Archive & Date Updates
- **Decision**: Execute `archiveEvent` and `updateEvent` (date changes) inside `runInTransaction`, mutating the `Event` document first (acquiring a WiredTiger write lock) and verifying zero confirmed bookings within the same transaction snapshot.
- **Rationale**: Prevents TOCTOU and write-skew races between concurrent bookings and admin lifecycle mutations.

## ADR-006: Fail-Closed Admin Seeder
- **Decision**: `seedAdminFromEnv()` throws `AdminSeedConflictError` if `ADMIN_EMAIL` matches an existing normal `user` account, and remains idempotent only when the matching account is already an `admin`.
- **Rationale**: Prevents accidental or malicious privilege escalation of a user-registered account without password verification.

## ADR-007: Pure-JS `bcryptjs` over Native `bcrypt`
- **Decision**: Use `bcryptjs` for password hashing instead of native C++ `bcrypt`.
- **Rationale**: Uses standard bcrypt hashes with identical security semantics while avoiding native N-API binary mismatches across Linux containers and CI runners.
