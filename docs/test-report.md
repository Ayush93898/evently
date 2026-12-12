# EVENTLY — Verification & Test Report

All results below reflect the test suites and quality gates executed during local development and verification. The report distinguishes successful test runs from tooling warnings.

## 1. Summary Matrix

| Verification Gate | Command | Result |
| --- | --- | --- |
| Prettier Formatting | `npm run format:check` | **PASS** (format check completed successfully) |
| ESLint Static Analysis | `npm run lint` | **PASS** (exit code 0; TypeScript parser compatibility warning reported) |
| TypeScript Strict Check | `npm run typecheck` | **PASS** (server + client) |
| Backend Unit, Integration & Concurrency | `npm run test:server:coverage` | **PASS** (8/8 suites, 39/39 tests) |
| Frontend Unit & Component | `npm run test:client` | **PASS** (4/4 files, 15/15 tests) |
| Production Build | `npm run build` | **PASS** (Vite + `tsc`) |
| Playwright E2E | `npm run test:e2e` with `E2E_BROWSER=chromium` | **PASS** (4/4 tests, 10 screenshots) |

## 2. Backend Code Coverage (`npm run test:server:coverage`)

| Scope | Statements | Branches | Functions | Lines |
| --- | ---: | ---: | ---: | ---: |
| **All Backend Files** | **91.37%** | **70.18%** | **94.79%** | **92.54%** |
| `src/config/env.ts` | **97.50%** | **83.33%** | **100.00%** | **97.36%** |
| `src/database/transaction.ts` | **91.42%** | **90.90%** | **100.00%** | **96.66%** |
| `src/modules/auth` | **96.62%** | 66.66% | **100.00%** | **96.62%** |
| `src/modules/bookings` | **95.45%** | **85.18%** | **100.00%** | **95.36%** |
| `src/modules/events` | **90.74%** | 70.76% | **96.77%** | **93.65%** |

## 3. Security Hardening, Transaction Safety, Environment Loading & Real Concurrency Verification

Executed against a real MongoDB WiredTiger replica set (`MongoMemoryReplSet`):

1. **Environment & production secret validation (`server/tests/unit/edgeCases.test.ts`, 4 tests)**:
   - Verifies production rejects recognizable placeholder JWT secrets (`replace-with`, `change-me`), rejects the development-only JWT fallback (`DEV_ONLY_JWT_SECRET`), rejects omitted/short secrets, and accepts a valid 32+ character production secret while preserving development defaults when omitted and rejecting blank `JWT_SECRET=`.

2. **Transaction retry safety, post-commit reconciliation & root `.env` loading (`server/tests/unit/transactionSafety.test.ts`, 7 tests)**:
   - Verifies root `.env` resolution and loading relative to `server/src/config` / `server/dist/config` regardless of `process.cwd()`.
   - Retries `runInTransaction` on `TransientTransactionError` / `WriteConflict` (code `112`).
   - Never blindly re-runs the transaction callback on `UnknownTransactionCommitResult` (verified callback executes strictly once).
   - Replays identical `Idempotency-Key` requests with `200 OK` (`Idempotency-Replayed: true`) and single seat decrement; rejects mismatched ticket count on the same key with `409 IDEMPOTENCY_KEY_CONFLICT`.
   - **Real post-commit ambiguous-result integration test**: Executes and commits a real MongoDB booking transaction, simulates `UnknownTransactionCommitResult` after commit, and verifies the service reconciles the original committed booking (`txExecutions === 1`, seats decremented once, only 1 booking document persisted).
   - Returns `503 AMBIGUOUS_COMMIT_RESULT` when `UnknownTransactionCommitResult` occurs without a committed booking.

3. **Event lifecycle & idempotency concurrency (`server/tests/concurrency/eventLifecycleConcurrency.test.ts`, 3 tests)**:
   - **Booking vs. Archive race (5 rounds)**: Strictly serializes; an archived event never has an active confirmed booking.
   - **Booking vs. Date-Update race (5 rounds)**: Strictly serializes; date updates are rejected (`409`) whenever a confirmed booking commits first.
   - **5 parallel identical `Idempotency-Key` bookings**: Produces exactly 1 `201 Created`, 4 `200 OK` replays, 1 persisted booking document, and 1 seat decrement.

4. **Seat & cancellation concurrency (`server/tests/concurrency/bookingConcurrency.test.ts`, 3 tests)**:
   - Last-seat contention, 5 concurrent multi-ticket bookings (never negative `availableSeats`), and simultaneous double-cancel restoring seats exactly once.

5. **Admin seeder security (`server/tests/unit/seedAdmin.test.ts`, 5 tests)**:
   - Rejects missing environment variables, short/weak passwords (<12 characters or missing uppercase/lowercase/digit/special), and recognizable placeholder passwords (`replace-with`, `change-me`, `placeholder`, weak defaults).
   - Creates admin on first run with a properly configured strong hashed password, remains idempotent for an existing admin, and throws `AdminSeedConflictError` without promoting an existing normal `user`.

## 4. Frontend & Playwright E2E Verification

- **Frontend (`npm run test:client`, 15 tests across 4 files)**: Covers formatting utilities, `AuthPage` and `ProtectedRoute`, `EventCard`, `EventDetailsPage` (including `Idempotency-Key` header injection, exact key reuse on retry after `AMBIGUOUS_COMMIT_RESULT` / network error, key rotation on ticket quantity change, and actionable `AMBIGUOUS_COMMIT_RESULT` UI guidance), `BookingConfirmationPage`, `MyBookingsPage`, and `AdminPage`.

- **Playwright E2E (4 isolated tests)**: Successfully executed locally using Chromium with `E2E_BROWSER=chromium`. The tests ran against the compiled production bundle served by Express on `http://localhost:5055`. Verified zero fatal console errors, zero horizontal overflow across desktop (`1440×900`) and mobile (`390×844`), and captured 10 screenshots in `docs/screenshots/`.

- **Browser configuration**: The Playwright configuration supports selecting the browser through the `E2E_BROWSER` environment variable. The reported 4/4 passing E2E result is from the Chromium run. This report does not claim a successful Firefox E2E run.

## 5. Quality Gate Notes

- **Prettier**: The repository formatting check completed successfully.
- **ESLint**: The lint command exited successfully (`0`). The local run reported a TypeScript parser compatibility warning because the installed TypeScript version was outside the parser's officially supported range. This was a warning, not an ESLint error.
- **TypeScript**: Strict type checking completed successfully for both client and server.
- **Production build**: Client and server production builds completed successfully.

## 6. Scope & Reproducibility

The results above describe the verified local test runs. To reproduce the main checks from the repository root:

```bash
npm run format:check
npm run lint
npm run typecheck
npm run test:server:coverage
npm run test:client
npm run build
```

For the verified Chromium E2E configuration, use PowerShell:

```powershell
$env:E2E_BROWSER="chromium"
npm run test:e2e
```

The E2E suite uses the Playwright configuration and test environment defined in the repository. The local Chromium run passed all 4 test cases and generated 10 screenshots.