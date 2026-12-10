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
MongoDB Replica Set (Mongoose ODM, WiredTiger Transactions)
```

## 3. Core Engineering Guarantees

### 3.1 Authentication & Authorization
- **Password Storage**: Passwords are hashed with `bcryptjs` (cost factor 10) and never returned in API payloads (`passwordHash` stripped at serialization).
- **Session Transport**: Signed JWTs are stored exclusively in `HttpOnly` cookies (`SameSite=Lax`, `Secure` in production). Tokens are never stored in `localStorage` or `sessionStorage`.
- **RBAC**: Public registration always creates `role: 'user'`. Admin accounts are provisioned strictly through an idempotent environment-driven seeder (`server/src/database/seedAdmin.ts`). All admin mutations and dashboard summary routes enforce `requireAuth` + `requireAdmin`.
- **CSRF & Abuse Controls**: State-changing `/api` requests validate `Origin`/`Referer` against `CLIENT_ORIGIN` (`csrfOriginProtection`), Helmet sets security headers, and `express-rate-limit` throttles auth and booking endpoints.

### 3.2 Transactional Booking & Concurrency Safety
- **Booking (`POST /api/v1/events/:eventId/book`)**: Executes inside a MongoDB replica-set transaction (`runInTransaction` with up to 5 retries on transient `WriteConflict` code 112 / `TransientTransactionError`). Inside the session, an atomic conditional `findOneAndUpdate` checks `_id`, `deletedAt: null`, `date > now`, and `availableSeats >= tickets` while decrementing `availableSeats` by `tickets`. If the condition fails, the transaction aborts and returns `409 INSUFFICIENT_SEATS` (or `400`/`404` as appropriate).
- **Server-Calculated Pricing**: Ticket prices are stored as integer paise (`ticketPricePaise`). The backend snapshots `ticketPriceAtBookingPaise` and computes `totalPricePaise = ticketPricePaise * tickets` inside the transaction; any client-supplied price is ignored.
- **Cancellation (`POST /api/v1/bookings/:bookingId/cancel`)**: Runs inside a MongoDB transaction. Atomically transitions a booking owned by the caller from `status: 'confirmed'` to `status: 'cancelled'` with `cancelledAt`, rejects already-cancelled or past-event bookings, and increments `availableSeats` on the parent event. Cancelled bookings cannot be restored to `confirmed`.

### 3.3 Event Lifecycle & Capacity Invariants
- Creating an event sets `availableSeats = totalSeats` and generates a unique `eventCode`.
- Generic `PUT /api/v1/events/:id` explicitly strips/rejects seat count changes; capacity expansion is routed exclusively through `POST /api/v1/events/:id/add-seats`, which atomically increments both `totalSeats` and `availableSeats`.
- Changing an event date or archiving (`DELETE /api/v1/events/:id`, soft-delete via `deletedAt`) is rejected with `409 Conflict` if any confirmed bookings exist for that event.

## 4. Deployment Topology (Render + MongoDB Atlas)
- **Build Command**: `npm ci && npm run build`
- **Start Command**: `npm start --workspace=server`
- **Database**: MongoDB Atlas M0/M10 cluster (replica set enabled by default for multi-document ACID transactions).
- **Single-Origin Serving**: `server/src/app.ts` serves `client/dist` for all non-`/api` routes, with JSON 404 handling for unknown `/api/*` paths.
