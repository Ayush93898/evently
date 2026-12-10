import mongoose from 'mongoose';
import * as transactionModule from '../../src/database/transaction';
import { BookingModel } from '../../src/modules/bookings/booking.model';
import { EventModel } from '../../src/modules/events/event.model';
import {
  createAuthenticatedAdmin,
  createAuthenticatedUser,
  futureDateIso,
} from '../helpers/testAuth';

describe('MongoDB Transaction Retry Safety & Booking Idempotency', () => {
  afterEach(() => {
    jest.restoreAllMocks();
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

    // Critical safety guarantee: callback executed strictly once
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

    // Same key with different ticket count must fail with 409
    const conflict = await user
      .post(`/api/v1/events/${eventId}/book`)
      .set('Idempotency-Key', key)
      .send({ tickets: 3 });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('IDEMPOTENCY_KEY_CONFLICT');

    // Seats were decremented only once (10 - 2 = 8)
    const eventDoc = await EventModel.findById(eventId);
    expect(eventDoc?.availableSeats).toBe(8);
    expect(await BookingModel.countDocuments({ eventId })).toBe(1);
  });

  it('reconciles committed booking on UnknownTransactionCommitResult when Idempotency-Key is present, and returns 503 when unconfirmed', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const { agent: user } = await createAuthenticatedUser({ email: 'ambig@evently.in' });

    const eventRes = await admin.post('/api/v1/events').send({
      name: 'Ambiguous Commit Opera',
      description: 'Testing ambiguous commit outcome reconciliation.',
      category: 'theatre',
      venue: 'Prithvi Theatre',
      city: 'Mumbai',
      date: futureDateIso(30),
      ticketPricePaise: 120000,
      totalSeats: 10,
    });
    const eventId = eventRes.body.data.event.id as string;
    const key = 'idem-ambiguous-commit-001';

    // 1. Seed a committed booking with that key, then simulate UnknownTransactionCommitResult
    const initial = await user
      .post(`/api/v1/events/${eventId}/book`)
      .set('Idempotency-Key', key)
      .send({ tickets: 2 });
    expect(initial.status).toBe(201);

    const ambiguousErr = Object.assign(new Error('Commit result unknown'), {
      errorLabels: ['UnknownTransactionCommitResult'],
    });
    jest.spyOn(transactionModule, 'runInTransaction').mockRejectedValueOnce(ambiguousErr);

    const reconciled = await user
      .post(`/api/v1/events/${eventId}/book`)
      .set('Idempotency-Key', key)
      .send({ tickets: 2 });
    expect(reconciled.status).toBe(200);
    expect(reconciled.body.data.booking.id).toBe(initial.body.data.booking.id);

    // 2. Without a committed record, UnknownTransactionCommitResult returns 503 AMBIGUOUS_COMMIT_RESULT
    jest.spyOn(transactionModule, 'runInTransaction').mockRejectedValueOnce(ambiguousErr);
    const unconfirmed = await user
      .post(`/api/v1/events/${eventId}/book`)
      .set('Idempotency-Key', 'idem-unconfirmed-commit-002')
      .send({ tickets: 1 });
    expect(unconfirmed.status).toBe(503);
    expect(unconfirmed.body.error.code).toBe('AMBIGUOUS_COMMIT_RESULT');
  });
});
