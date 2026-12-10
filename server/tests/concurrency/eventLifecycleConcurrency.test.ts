import { BookingModel } from '../../src/modules/bookings/booking.model';
import { EventModel } from '../../src/modules/events/event.model';
import {
  createAuthenticatedAdmin,
  createAuthenticatedUser,
  futureDateIso,
} from '../helpers/testAuth';

describe('Event Lifecycle & Idempotency Concurrency (MongoDB Replica Set Transactions)', () => {
  it('serializes concurrent booking and archive so an archived event never has active confirmed bookings', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const { agent: user } = await createAuthenticatedUser({ email: 'arch-race@evently.in' });

    for (let round = 0; round < 5; round++) {
      const eventRes = await admin.post('/api/v1/events').send({
        name: `Archive Race Event ${round}`,
        description: 'Testing transactional coordination between booking and event archival.',
        category: 'concert',
        venue: 'Jio World Garden',
        city: 'Mumbai',
        date: futureDateIso(20 + round),
        ticketPricePaise: 150000,
        totalSeats: 10,
      });
      const eventId = eventRes.body.data.event.id as string;

      const [bookRes, archiveRes] = await Promise.all([
        user.post(`/api/v1/events/${eventId}/book`).send({ tickets: 2 }),
        admin.delete(`/api/v1/events/${eventId}`),
      ]);

      // Exactly one of the two operations must win; the other must fail with 409
      const statuses = [bookRes.status, archiveRes.status].sort((a, b) => a - b);
      expect(statuses === undefined ? [] : statuses).toEqual(
        bookRes.status === 201 ? [201, 409] : [200, 409],
      );

      const eventDoc = await EventModel.findById(eventId);
      const confirmedCount = await BookingModel.countDocuments({
        eventId,
        status: 'confirmed',
      });

      if (archiveRes.status === 200) {
        // Archive won -> event is archived, zero confirmed bookings, seats untouched
        expect(eventDoc?.deletedAt).not.toBeNull();
        expect(confirmedCount).toBe(0);
        expect(eventDoc?.availableSeats).toBe(10);
        expect(bookRes.body.error.code).toBe('EVENT_ARCHIVED');
      } else {
        // Booking won -> event remains active, booking confirmed, archive rejected with 409
        expect(eventDoc?.deletedAt).toBeNull();
        expect(confirmedCount).toBe(1);
        expect(eventDoc?.availableSeats).toBe(8);
        expect(archiveRes.body.error.code).toBe('EVENT_HAS_CONFIRMED_BOOKINGS');
      }
    }
  });

  it('serializes concurrent booking and event date-update without violating date-change business rules', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const { agent: user } = await createAuthenticatedUser({ email: 'date-race@evently.in' });

    for (let round = 0; round < 5; round++) {
      const initialDate = futureDateIso(30 + round);
      const updatedDate = futureDateIso(60 + round);

      const eventRes = await admin.post('/api/v1/events').send({
        name: `Date Race Event ${round}`,
        description: 'Testing transactional coordination between booking and date updates.',
        category: 'conference',
        venue: 'BIEC Bengaluru',
        city: 'Bengaluru',
        date: initialDate,
        ticketPricePaise: 250000,
        totalSeats: 20,
      });
      const eventId = eventRes.body.data.event.id as string;

      const [bookRes, updateRes] = await Promise.all([
        user.post(`/api/v1/events/${eventId}/book`).send({ tickets: 2 }),
        admin.put(`/api/v1/events/${eventId}`).send({ date: updatedDate }),
      ]);

      const eventDoc = await EventModel.findById(eventId);
      const confirmedBookings = await BookingModel.find({ eventId, status: 'confirmed' });

      if (updateRes.status === 409) {
        // Booking committed first -> date update rejected, original date preserved
        expect(bookRes.status).toBe(201);
        expect(updateRes.body.error.code).toBe('EVENT_HAS_CONFIRMED_BOOKINGS');
        expect(eventDoc?.date.toISOString()).toBe(initialDate);
        expect(confirmedBookings).toHaveLength(1);
        expect(eventDoc?.availableSeats).toBe(18);
      } else {
        // Date update committed first while 0 bookings existed -> new date persisted,
        // and any booking that subsequently committed saw the updated event cleanly.
        expect(updateRes.status).toBe(200);
        expect(eventDoc?.date.toISOString()).toBe(updatedDate);
        expect(eventDoc?.availableSeats).toBe(
          20 - confirmedBookings.reduce((sum, b) => sum + b.tickets, 0),
        );
      }
    }
  });

  it('deduplicates 5 simultaneous booking requests sharing the same Idempotency-Key', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const { agent: user } = await createAuthenticatedUser({ email: 'idem-race@evently.in' });

    const eventRes = await admin.post('/api/v1/events').send({
      name: 'Concurrent Idempotency Show',
      description: 'Five parallel retries with the exact same Idempotency-Key.',
      category: 'concert',
      venue: 'NSCI Dome',
      city: 'Mumbai',
      date: futureDateIso(40),
      ticketPricePaise: 100000,
      totalSeats: 10,
    });
    const eventId = eventRes.body.data.event.id as string;
    const key = 'concurrent-idem-key-2027-abc';

    const responses = await Promise.all(
      [1, 2, 3, 4, 5].map(() =>
        user.post(`/api/v1/events/${eventId}/book`).set('Idempotency-Key', key).send({ tickets: 3 }),
      ),
    );

    const createdCount = responses.filter((r) => r.status === 201).length;
    const replayedCount = responses.filter((r) => r.status === 200).length;
    expect(createdCount).toBe(1);
    expect(createdCount + replayedCount).toBe(5);

    const bookingIds = new Set(responses.map((r) => r.body.data.booking.id));
    expect(bookingIds.size).toBe(1);

    const eventDoc = await EventModel.findById(eventId);
    expect(eventDoc?.availableSeats).toBe(7);
    expect(await BookingModel.countDocuments({ eventId })).toBe(1);
  });
});
