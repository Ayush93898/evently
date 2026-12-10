import fs from 'fs';
import mongoose from 'mongoose';
import os from 'os';
import path from 'path';
import { loadEnvFiles, resolveRootEnvPath } from '../../src/config/env';
import * as transactionModule from '../../src/database/transaction';
import { BookingModel } from '../../src/modules/bookings/booking.model';
import { EventModel } from '../../src/modules/events/event.model';
import {
  createAuthenticatedAdmin,
  createAuthenticatedUser,
  futureDateIso,
} from '../helpers/testAuth';

describe('MongoDB Transaction Retry Safety, Booking Idempotency & Env Loading', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('resolves and loads monorepo root .env relative to config module location regardless of CWD', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'evently-env-test-'));
    const fakeConfigDir = path.join(tmpRoot, 'server', 'src', 'config');
    fs.mkdirSync(fakeConfigDir, { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, '.env'), 'EVENTLY_TEST_ROOT_VAR=loaded-from-root\n');

    const prevCwd = process.cwd();
    delete process.env.EVENTLY_TEST_ROOT_VAR;
    try {
      process.chdir(os.tmpdir());
      expect(resolveRootEnvPath(fakeConfigDir)).toBe(path.join(tmpRoot, '.env'));
      const loaded = loadEnvFiles(fakeConfigDir);
      expect(loaded).toContain(path.join(tmpRoot, '.env'));
      expect(process.env.EVENTLY_TEST_ROOT_VAR).toBe('loaded-from-root');
    } finally {
      process.chdir(prevCwd);
      delete process.env.EVENTLY_TEST_ROOT_VAR;
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('classifies TransientTransactionError/WriteConflict as retryable and UnknownTransactionCommitResult as non-retryable', () => {
    expect(
      transactionModule.isRetryableTransientTransactionError({
        code: 112,
        errorLabels: ['TransientTransactionError'],
      }),
    ).toBe(true);

    expect(
      transactionModule.isRetryableTransientTransactionError({
        errorLabels: ['TransientTransactionError'],
      }),
    ).toBe(true);

    expect(
      transactionModule.isRetryableTransientTransactionError({
        errorLabels: ['UnknownTransactionCommitResult'],
      }),
    ).toBe(false);

    expect(
      transactionModule.isRetryableTransientTransactionError({
        code: 112,
        errorLabels: ['UnknownTransactionCommitResult'],
      }),
    ).toBe(false);

    expect(
      transactionModule.isUnknownTransactionCommitResult({
        hasErrorLabel: (label: string) => label === 'UnknownTransactionCommitResult',
      }),
    ).toBe(true);
  });

  it('retries runInTransaction on TransientTransactionError and succeeds on retry', async () => {
    let attempts = 0;
    const realStartSession = mongoose.startSession.bind(mongoose);
    jest.spyOn(mongoose, 'startSession').mockImplementation(async () => {
      const session = await realStartSession();
      const origWithTx = session.withTransaction.bind(session);
      jest.spyOn(session, 'withTransaction').mockImplementation(async (fn, opts) => {
        attempts++;
        if (attempts === 1) {
          const transientErr = Object.assign(new Error('Write conflict'), {
            code: 112,
            errorLabels: ['TransientTransactionError'],
          });
          throw transientErr;
        }
        return origWithTx(fn, opts);
      });
      return session;
    });

    const result = await transactionModule.runInTransaction(async () => 'ok', {
      maxRetries: 3,
      baseDelayMs: 5,
    });

    expect(result).toBe('ok');
    expect(attempts).toBe(2);
  });

  it('never blindly retries the transaction callback on UnknownTransactionCommitResult', async () => {
    let callbackRuns = 0;
    const realStartSession = mongoose.startSession.bind(mongoose);
    jest.spyOn(mongoose, 'startSession').mockImplementation(async () => {
      const session = await realStartSession();
      jest.spyOn(session, 'withTransaction').mockImplementation(async (fn) => {
        await fn(session);
        const ambiguousErr = Object.assign(new Error('Network interrupted during commit'), {
          errorLabels: ['UnknownTransactionCommitResult'],
        });
        throw ambiguousErr;
      });
      return session;
    });

    await expect(
      transactionModule.runInTransaction(
        async () => {
          callbackRuns++;
          return 'committed-maybe';
        },
        { maxRetries: 5, baseDelayMs: 5 },
      ),
    ).rejects.toThrow('Network interrupted during commit');

    expect(callbackRuns).toBe(1);
  });

  it('prevents duplicate bookings via Idempotency-Key and rejects conflicting ticket quantities', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const { agent: user } = await createAuthenticatedUser({ email: 'idem@evently.in' });

    const eventRes = await admin.post('/api/v1/events').send({
      name: 'Idempotent Symphony',
      description: 'Testing booking idempotency keys and replay safety.',
      category: 'concert',
      venue: 'NCPA',
      city: 'Mumbai',
      date: futureDateIso(25),
      ticketPricePaise: 100000,
      totalSeats: 10,
    });
    const eventId = eventRes.body.data.event.id as string;
    const key = 'idem-booking-key-2027-001';

    const first = await user
      .post(`/api/v1/events/${eventId}/book`)
      .set('Idempotency-Key', key)
      .send({ tickets: 2 });
    expect(first.status).toBe(201);

    const replay = await user
      .post(`/api/v1/events/${eventId}/book`)
      .set('Idempotency-Key', key)
      .send({ tickets: 2 });
    expect(replay.status).toBe(200);
    expect(replay.headers['idempotency-replayed']).toBe('true');
    expect(replay.body.data.booking.id).toBe(first.body.data.booking.id);
    expect(replay.body.data.booking.bookingReference).toBe(
      first.body.data.booking.bookingReference,
    );

    const conflict = await user
      .post(`/api/v1/events/${eventId}/book`)
      .set('Idempotency-Key', key)
      .send({ tickets: 3 });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('IDEMPOTENCY_KEY_CONFLICT');

    const eventDoc = await EventModel.findById(eventId);
    expect(eventDoc?.availableSeats).toBe(8);
    expect(await BookingModel.countDocuments({ eventId })).toBe(1);
  });

  it('commits a real MongoDB booking transaction, simulates post-commit UnknownTransactionCommitResult, and reconciles without double-booking', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const { agent: user } = await createAuthenticatedUser({ email: 'post-commit-ambig@evently.in' });

    const eventRes = await admin.post('/api/v1/events').send({
      name: 'Post-Commit Ambiguous Concert',
      description: 'Real transaction commits before UnknownTransactionCommitResult is thrown.',
      category: 'concert',
      venue: 'Shanmukhananda Hall',
      city: 'Mumbai',
      date: futureDateIso(28),
      ticketPricePaise: 150000,
      totalSeats: 10,
    });
    const eventId = eventRes.body.data.event.id as string;
    const key = 'idem-real-post-commit-001';

    // Intercept session.withTransaction: execute & commit the REAL MongoDB transaction,
    // then throw UnknownTransactionCommitResult to simulate a dropped ack after commit.
    let txExecutions = 0;
    const realStartSession = mongoose.startSession.bind(mongoose);
    jest.spyOn(mongoose, 'startSession').mockImplementation(async () => {
      const session = await realStartSession();
      const origWithTx = session.withTransaction.bind(session);
      jest.spyOn(session, 'withTransaction').mockImplementation(async (fn, opts) => {
        txExecutions++;
        await origWithTx(fn, opts);
        throw Object.assign(new Error('Simulated network drop after server commit'), {
          errorLabels: ['UnknownTransactionCommitResult'],
        });
      });
      return session;
    });

    const response = await user
      .post(`/api/v1/events/${eventId}/book`)
      .set('Idempotency-Key', key)
      .send({ tickets: 3 });

    // Service reconciled the real committed booking without re-running the transaction
    expect(response.status).toBe(200);
    expect(response.headers['idempotency-replayed']).toBe('true');
    expect(response.body.data.booking.tickets).toBe(3);
    expect(txExecutions).toBe(1);

    // Seats were decremented strictly once (10 - 3 = 7) and only 1 booking exists
    const eventDoc = await EventModel.findById(eventId);
    expect(eventDoc?.availableSeats).toBe(7);

    const bookings = await BookingModel.find({ eventId });
    expect(bookings).toHaveLength(1);
    expect(bookings[0]._id.toString()).toBe(response.body.data.booking.id);
    expect(bookings[0].idempotencyKey).toBe(key);
  });

  it('returns 503 AMBIGUOUS_COMMIT_RESULT when UnknownTransactionCommitResult occurs without a committed booking', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const { agent: user } = await createAuthenticatedUser({ email: 'unconfirmed@evently.in' });

    const eventRes = await admin.post('/api/v1/events').send({
      name: 'Unconfirmed Commit Opera',
      description: 'Testing unconfirmed UnknownTransactionCommitResult error response.',
      category: 'theatre',
      venue: 'Prithvi Theatre',
      city: 'Mumbai',
      date: futureDateIso(30),
      ticketPricePaise: 120000,
      totalSeats: 10,
    });
    const eventId = eventRes.body.data.event.id as string;

    const ambiguousErr = Object.assign(new Error('Commit result unknown'), {
      errorLabels: ['UnknownTransactionCommitResult'],
    });
    jest.spyOn(transactionModule, 'runInTransaction').mockRejectedValueOnce(ambiguousErr);

    const unconfirmed = await user
      .post(`/api/v1/events/${eventId}/book`)
      .set('Idempotency-Key', 'idem-unconfirmed-commit-002')
      .send({ tickets: 1 });
    expect(unconfirmed.status).toBe(503);
    expect(unconfirmed.body.error.code).toBe('AMBIGUOUS_COMMIT_RESULT');
  });
});
