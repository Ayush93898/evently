import mongoose from 'mongoose';
import request from 'supertest';
import { app } from '../../src/app';
import { BookingModel } from '../../src/modules/bookings/booking.model';
import { EventModel } from '../../src/modules/events/event.model';
import {
  createAuthenticatedAdmin,
  createAuthenticatedUser,
  futureDateIso,
} from '../helpers/testAuth';

describe('Booking & Cancellation Transactions (/api/v1/events/:eventId/book & /api/v1/bookings)', () => {
  async function seedEvent(
    adminAgent: ReturnType<typeof request.agent>,
    overrides: Record<string, unknown> = {},
  ) {
    const res = await adminAgent.post('/api/v1/events').send({
      name: 'Midnight Echoes: India Arena Tour',
      artist: 'Midnight Echoes',
      description: 'Open-air 360-degree lighting rig and full live brass section.',
      category: 'concert',
      venue: 'Jio World Garden, BKC',
      city: 'Mumbai',
      date: futureDateIso(30),
      ticketPricePaise: 249900,
      totalSeats: 10,
      ...overrides,
    });
    return res.body.data.event as {
      id: string;
      availableSeats: number;
      totalSeats: number;
      ticketPricePaise: number;
    };
  }

  it('books tickets atomically, computes total on server, ignores client price, and preserves price snapshot', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const { agent: user } = await createAuthenticatedUser();
    const event = await seedEvent(admin, { ticketPricePaise: 250000, totalSeats: 10 });

    const bookRes = await user.post(`/api/v1/events/${event.id}/book`).send({
      tickets: 2,
      ticketPricePaise: 1, // malicious client override must be ignored
      totalPricePaise: 2,
    });

    expect(bookRes.status).toBe(201);
    expect(bookRes.body.success).toBe(true);
    const booking = bookRes.body.data.booking;
    expect(booking.bookingReference).toMatch(/^EVT-/);
    expect(booking.tickets).toBe(2);
    expect(booking.ticketPriceAtBookingPaise).toBe(250000);
    expect(booking.totalPricePaise).toBe(500000);
    expect(booking.status).toBe('confirmed');

    // Seats decremented
    const updatedEvent = await request(app).get(`/api/v1/events/${event.id}`);
    expect(updatedEvent.body.data.event.availableSeats).toBe(8);

    // Admin changes event price later; historical booking snapshot remains 250000 / 500000
    await admin.put(`/api/v1/events/${event.id}`).send({ ticketPricePaise: 400000 });
    const fetched = await user.get(`/api/v1/bookings/${booking.id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.data.booking.ticketPriceAtBookingPaise).toBe(250000);
    expect(fetched.body.data.booking.totalPricePaise).toBe(500000);
  });

  it('rejects unauthenticated, invalid quantity, insufficient seats, archived, and past event bookings', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const { agent: user } = await createAuthenticatedUser();
    const event = await seedEvent(admin, { totalSeats: 2 });

    // Unauthenticated
    const anonRes = await request(app)
      .post(`/api/v1/events/${event.id}/book`)
      .send({ tickets: 1 });
    expect(anonRes.status).toBe(401);

    // Invalid quantities
    const zeroQty = await user.post(`/api/v1/events/${event.id}/book`).send({ tickets: 0 });
    expect(zeroQty.status).toBe(400);

    const floatQty = await user.post(`/api/v1/events/${event.id}/book`).send({ tickets: 1.5 });
    expect(floatQty.status).toBe(400);

    // Insufficient seats
    const tooMany = await user.post(`/api/v1/events/${event.id}/book`).send({ tickets: 5 });
    expect(tooMany.status).toBe(409);
    expect(tooMany.body.error.code).toBe('INSUFFICIENT_SEATS');

    // Archived event
    await admin.delete(`/api/v1/events/${event.id}`);
    const archivedRes = await user.post(`/api/v1/events/${event.id}/book`).send({ tickets: 1 });
    expect(archivedRes.status).toBe(409);

    // Past event (inserted directly in DB to simulate already-started event)
    const pastEvent = await EventModel.create({
      eventCode: 'EVT-PAST-001',
      name: 'Past Concert',
      description: 'An event that has already taken place in the past.',
      category: 'concert',
      venue: 'Old Hall',
      city: 'Mumbai',
      date: new Date(Date.now() - 3600 * 1000),
      ticketPricePaise: 100000,
      totalSeats: 50,
      availableSeats: 50,
      createdBy: new mongoose.Types.ObjectId(),
      deletedAt: null,
    });
    const pastRes = await user
      .post(`/api/v1/events/${pastEvent._id.toString()}/book`)
      .send({ tickets: 1 });
    expect(pastRes.status).toBe(409);
    expect(pastRes.body.error.code).toBe('EVENT_ALREADY_STARTED');
  });

  it('rolls back seat decrement if booking creation fails inside the MongoDB transaction', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const { agent: user } = await createAuthenticatedUser();
    const event = await seedEvent(admin, { totalSeats: 5 });

    const createSpy = jest
      .spyOn(BookingModel, 'create')
      .mockRejectedValueOnce(new Error('Simulated DB write failure'));

    const res = await user.post(`/api/v1/events/${event.id}/book`).send({ tickets: 3 });
    expect(res.status).toBe(500);
    createSpy.mockRestore();

    // Verify rollback: seats must remain untouched at 5
    const afterEvent = await EventModel.findById(event.id);
    expect(afterEvent?.availableSeats).toBe(5);
    const bookingsCount = await BookingModel.countDocuments({ eventId: event.id });
    expect(bookingsCount).toBe(0);
  });

  it('enforces ownership, lists user bookings, cancels atomically, restores seats, and blocks invalid cancellations', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const { agent: owner } = await createAuthenticatedUser({ email: 'owner@evently.in' });
    const { agent: otherUser } = await createAuthenticatedUser({ email: 'other@evently.in' });
    const event = await seedEvent(admin, { totalSeats: 10 });

    const bookRes = await owner.post(`/api/v1/events/${event.id}/book`).send({ tickets: 3 });
    const bookingId = bookRes.body.data.booking.id as string;

    // Confirmed booking blocks event date change and archive
    const dateChangeBlocked = await admin
      .put(`/api/v1/events/${event.id}`)
      .send({ date: futureDateIso(60) });
    expect(dateChangeBlocked.status).toBe(409);

    const archiveBlocked = await admin.delete(`/api/v1/events/${event.id}`);
    expect(archiveBlocked.status).toBe(409);

    // Another user cannot view or cancel owner's booking
    const otherView = await otherUser.get(`/api/v1/bookings/${bookingId}`);
    expect(otherView.status).toBe(403);

    const otherCancel = await otherUser.post(`/api/v1/bookings/${bookingId}/cancel`);
    expect(otherCancel.status).toBe(403);

    // Owner lists bookings
    const listRes = await owner.get('/api/v1/bookings/me');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.bookings).toHaveLength(1);

    // Owner cancels booking
    const cancelRes = await owner.post(`/api/v1/bookings/${bookingId}/cancel`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.booking.status).toBe('cancelled');
    expect(cancelRes.body.data.booking.cancelledAt).toBeTruthy();

    // Seats restored to 10
    const afterEvent = await EventModel.findById(event.id);
    expect(afterEvent?.availableSeats).toBe(10);

    // Cannot cancel an already cancelled booking
    const cancelAgain = await owner.post(`/api/v1/bookings/${bookingId}/cancel`);
    expect(cancelAgain.status).toBe(409);

    // Now that no confirmed bookings remain, archive succeeds and booking history is preserved
    const archiveOk = await admin.delete(`/api/v1/events/${event.id}`);
    expect(archiveOk.status).toBe(200);

    const historyRes = await owner.get('/api/v1/bookings/me');
    expect(historyRes.body.data.bookings).toHaveLength(1);
    expect(historyRes.body.data.bookings[0].status).toBe('cancelled');
  });

  it('rejects cancellation after an event has already started', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const { agent: user } = await createAuthenticatedUser();
    const event = await seedEvent(admin, { totalSeats: 10 });

    const bookRes = await user.post(`/api/v1/events/${event.id}/book`).send({ tickets: 2 });
    const bookingId = bookRes.body.data.booking.id as string;

    // Move event date into the past directly in DB to simulate event start
    await EventModel.findByIdAndUpdate(event.id, { date: new Date(Date.now() - 60000) });

    const cancelPast = await user.post(`/api/v1/bookings/${bookingId}/cancel`);
    expect(cancelPast.status).toBe(409);
    expect(cancelPast.body.error.code).toBe('EVENT_ALREADY_STARTED');
  });
});
