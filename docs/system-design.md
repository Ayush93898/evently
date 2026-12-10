# EVENTLY — System Design

## 1. Architectural Style
EVENTLY is implemented as a **modular monolith** in an npm-workspaces TypeScript monorepo (`client/` and `server/`). In production, Express serves both the `/api/v1` REST API and the compiled React SPA (`client/dist`) from a single origin. This removes cross-origin cookie friction while keeping deployment simple on Render + MongoDB Atlas.

## 2. High-Level Architecture

```
Browser (React 18 + Vite + TanStack Query + Tailwind Midnight Editorial UI)
   │  HttpOnly Cookie (JWT, SameSite=Lax, Secure in prod)
   ▼
Express.js API & Static Host (Helmet, CORS, Rate Limiter, CSRF Origin Guard, Zod)
   ├── /api/v1/auth       -> AuthController -> AuthService -> UserModel
   ├── /api/v1/events     -> EventController -> EventService -> EventModel
   ├── /api/v1/admin      -> EventController (Admin RBAC) -> EventService
   ├── /api/v1/bookings   -> BookingController -> BookingService -> BookingModel + EventModel
   └── /api/docs          -> Swagger UI (OpenAPI 3.0.3)
   │
   ▼
MongoDB Replica Set (Mongoose ODM, WiredTiger Snapshot Transactions)
```

## 3. Core Engineering Guarantees

### 3.1 Authentication, Authorization & Admin Seeding
- **Password Storage**: Passwords are hashed with `bcryptjs` (cost factor 10, `select: false`) and never returned in API payloads.
- **Session Transport**: Signed JWTs are stored exclusively in `HttpOnly` cookies (`SameSite=Lax`, `Secure` in production). Tokens are never stored in `localStorage` or `sessionStorage`.
- **RBAC & Admin Seeder**: Public registration always creates `role: 'user'`. Admin accounts are provisioned strictly through an environment-driven seeder (`server/src/database/seedAdmin.ts`). The seeder is idempotent when the configured email already belongs to an `admin`, and **fails safely (`AdminSeedConflictError`)** if the email belongs to an existing normal `user`—never silently promoting a normal account.
- **CSRF & Abuse Controls**: State-changing `/api` requests validate `Origin`/`Referer` against `CLIENT_ORIGIN` (`csrfOriginProtection`), Helmet sets security headers, and `express-rate-limit` throttles auth and booking endpoints.

### 3.2 Transactional Retry Safety, Idempotency & Concurrency
- **Safe Transaction Wrapper (`server/src/database/transaction.ts`)**: Uses the MongoDB Node.js driver's `session.withTransaction` with `readConcern: { level: 'snapshot' }` and `writeConcern: { w: 'majority' }`. Outer retries occur **only** on retryable transient transaction errors (`TransientTransactionError` / `WriteConflict` code `112`). `UnknownTransactionCommitResult` is **never** blindly retried because an earlier transaction may have already committed.
- **Booking Idempotency (`POST /api/v1/events/:eventId/book`)**: Accepts an optional `Idempotency-Key` header (or `idempotencyKey` body field) enforced by a partial unique index on `{ userId, eventId, idempotencyKey }`. Replaying the same key returns `200 OK` (`Idempotency-Replayed: true`) with the original booking without double-decrementing seats; reusing the key with a different ticket quantity fails with `409 IDEMPOTENCY_KEY_CONFLICT`. If `UnknownTransactionCommitResult` occurs, the service performs a read-only lookup for the idempotency key and returns the committed booking if found, or returns `503 AMBIGUOUS_COMMIT_RESULT` without re-executing the booking transaction.
- **Server-Calculated Pricing**: Ticket prices are stored as integer paise (`ticketPricePaise`). The backend snapshots `ticketPriceAtBookingPaise` and computes `totalPricePaise = ticketPricePaise * tickets` inside the transaction; any client-supplied price is ignored.
- **Cancellation (`POST /api/v1/bookings/:bookingId/cancel`)**: Runs inside `runInTransaction`. Atomically transitions a booking owned by the caller from `status: 'confirmed'` to `status: 'cancelled'` with `cancelledAt`, rejects already-cancelled or past-event bookings, and increments `availableSeats` on the parent event exactly once.

### 3.3 Transactional Event Lifecycle Coordination
- Creating an event sets `availableSeats = totalSeats` and generates a unique `eventCode`.
- Generic `PUT /api/v1/events/:id` never modifies seat counts; capacity expansion is routed exclusively through `POST /api/v1/events/:id/add-seats`.
- **Archive & Date-Update Serialization**: Both `archiveEvent` (`DELETE /api/v1/events/:id`) and `updateEvent` (when modifying `date`) execute inside `runInTransaction`, taking a WiredTiger write lock on the `Event` document via `findOneAndUpdate` and checking `BookingModel.countDocuments({ eventId, status: 'confirmed' }).session(session)` inside the same transaction snapshot. Because `createBooking` also mutates the `Event` document, concurrent booking vs. archive and booking vs. date-update operations serialize strictly—preventing write skew, archived events with active bookings, or date changes after a booking commits.

## 4. Deployment Topology (Render + MongoDB Atlas)
- **Build Command**: `npm ci && npm run build`
- **Start Command**: `npm start --workspace=server`
- **Database**: MongoDB Atlas cluster (replica set enabled by default for multi-document ACID transactions).
- **Single-Origin Serving**: `server/src/app.ts` serves `client/dist` for all non-`/api` routes, with JSON 404 handling for unknown `/api/*` paths.
