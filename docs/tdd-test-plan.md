# EVENTLY — TDD Test Plan

## 1. Red -> Green -> Refactor Workflow
Backend modules were implemented milestone-by-milestone using strict Test-Driven Development against a real MongoDB replica set (`mongodb-memory-server` `MongoMemoryReplSet` with WiredTiger):

1. **Auth Milestone (`f03275e`)**: Wrote `server/tests/integration/auth.test.ts` (7 tests covering registration, email normalization, HttpOnly cookie, role escalation prevention, duplicate email `409`, weak password `400`, login, `/me` JWT verification, and logout). Observed RED (`404`), implemented auth module, observed 7/7 GREEN.
2. **Events & Admin Milestone (`9cde24a`)**: Wrote `server/tests/integration/events.test.ts` (5 tests covering admin creation, RBAC rejection, validation & duplicate `eventCode`, search/combined filters/sort/pagination, metadata edit without seat mutation, atomic `add-seats`, and soft-archive). Observed RED, implemented events & admin modules, observed 12/12 GREEN.
3. **Booking, Cancellation & Real Concurrency Milestone (`bc380e3`)**: Wrote `server/tests/integration/bookings.test.ts` (5 tests) and `server/tests/concurrency/bookingConcurrency.test.ts` (3 real concurrent transaction tests: last-seat race, 5 simultaneous multi-ticket bookings never causing negative seats, and double-cancel race restoring seats exactly once). Observed RED, implemented transactional `booking.service.ts` with transient `WriteConflict` retries, observed 20/20 GREEN.
4. **Edge Cases & Swagger Milestone (`d092f0e`)**: Added `server/tests/unit/edgeCases.test.ts` (3 tests covering `/health`, `/api/docs.json`, env validation, venue/date-range filters, archived admin listing, and invalid booking IDs). Observed 23/23 GREEN.

## 2. Frontend Test Plan (Vitest + React Testing Library)
- `client/tests/utils.test.ts`: Paise-to-INR formatting, IST date formatting, user initials, past-date checks.
- `client/tests/AuthAndGuards.test.tsx`: Auth mode tab switching, Zod validation feedback, `ProtectedRoute` unauthenticated redirect & admin RBAC guard.
- `client/tests/EventsAndBooking.test.tsx`: `EventCard`, `EventDetailsPage` booking panel states (Login Required, Sold Out, Available quantity/total calculation, `INSUFFICIENT_SEATS` alert), and `BookingConfirmationPage` reference & price snapshot display.
- `client/tests/MyBookingsAndAdmin.test.tsx`: `MyBookingsPage` tab filtering and cancellation confirmation modal; `AdminPage` metrics, add-seats live preview, and archive conflict error display.

## 3. End-to-End Test Plan (Playwright)
- `e2e/evently.spec.ts` executes all 16 user and admin journeys against an isolated production Express + React bundle backed by `MongoMemoryReplSet` (`server/src/scripts/e2eServer.ts`), verifies zero fatal console errors and zero horizontal overflow at `1440x900` and `390x844`, and captures 10 genuine screenshots into `docs/screenshots/`.
