import { BookingModel } from '../../src/modules/bookings/booking.model';
import { EventModel } from '../../src/modules/events/event.model';
import {
  createAuthenticatedAdmin,
  createAuthenticatedUser,
  futureDateIso,
} from '../helpers/testAuth';

describe('Real Database Concurrency Tests (MongoDB Replica Set Transactions)', () => {
  it('allows exactly one user to book the last available seat under simultaneous requests', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const { agent: user1 } = await createAuthenticatedUser({ email: 'race1@evently.in' });
    const { agent: user2 } = await createAuthenticatedUser({ email: 'race2@evently.in' });

    const eventRes = await admin.post('/api/v1/events').send({
      name: 'Last Seat Showdown',
      description: 'Concurrency verification event with exactly 1 seat remaining.',
      category: 'concert',
      venue: 'Royal Opera House',
      city: 'Mumbai',
      date: futureDateIso(15),
      ticketPricePaise: 150000,
      totalSeats: 1,
    });
    const eventId = eventRes.body.data.event.id as string;

    const [res1, res2] = await Promise.all([
      user1.post(`/api/v1/events/${eventId}/book`).send({ tickets: 1 }),
      user2.post(`/api/v1/events/${eventId}/book`).send({ tickets: 1 }),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const eventDoc = await EventModel.findById(eventId);
    expect(eventDoc?.availableSeats).toBe(0);

    const confirmedCount = await BookingModel.countDocuments({
      eventId,
      status: 'confirmed',
    });
    expect(confirmedCount).toBe(1);
  });

  it('never lets availableSeats become negative under 5 concurrent multi-ticket requests', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const users = await Promise.all(
      [1, 2, 3, 4, 5].map((n) => createAuthenticatedUser({ email: `burst${n}@evently.in` })),
    );

    const eventRes = await admin.post('/api/v1/events').send({
      name: 'Burst Demand Concert',
      description: 'Only 3 seats available while 5 users try to book 2 tickets each.',
      category: 'concert',
      venue: 'NSCI Dome',
      city: 'Mumbai',
      date: futureDateIso(20),
      ticketPricePaise: 200000,
      totalSeats: 3,
    });
    const eventId = eventRes.body.data.event.id as string;

    const results = await Promise.all(
      users.map(({ agent }) => agent.post(`/api/v1/events/${eventId}/book`).send({ tickets: 2 })),
    );

    const succeeded = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);

    expect(succeeded).toHaveLength(1);
    expect(conflicts).toHaveLength(4);

    const eventDoc = await EventModel.findById(eventId);
    expect(eventDoc?.availableSeats).toBe(1);
    expect(eventDoc!.availableSeats).toBeGreaterThanOrEqual(0);
  });

  it('restores seats exactly once when two simultaneous cancel requests target the same booking', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const { agent: user } = await createAuthenticatedUser({ email: 'doublecancel@evently.in' });

    const eventRes = await admin.post('/api/v1/events').send({
      name: 'Concurrent Cancellation Event',
      description: 'Verifies idempotent atomic seat restoration during simultaneous cancel calls.',
      category: 'theatre',
      venue: 'Prithvi Theatre',
      city: 'Mumbai',
      date: futureDateIso(25),
      ticketPricePaise: 95000,
      totalSeats: 10,
    });
    const eventId = eventRes.body.data.event.id as string;

    const bookRes = await user.post(`/api/v1/events/${eventId}/book`).send({ tickets: 4 });
    expect(bookRes.status).toBe(201);
    const bookingId = bookRes.body.data.booking.id as string;

    // Fire two simultaneous cancellation requests
    const [c1, c2] = await Promise.all([
      user.post(`/api/v1/bookings/${bookingId}/cancel`),
      user.post(`/api/v1/bookings/${bookingId}/cancel`),
    ]);

    const statuses = [c1.status, c2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const eventDoc = await EventModel.findById(eventId);
    expect(eventDoc?.availableSeats).toBe(10); // Restored from 6 -> 10 exactly once, NEVER 14

    const bookingDoc = await BookingModel.findById(bookingId);
    expect(bookingDoc?.status).toBe('cancelled');
  });
});
