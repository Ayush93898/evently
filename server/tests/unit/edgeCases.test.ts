import mongoose from 'mongoose';
import request from 'supertest';
import { app } from '../../src/app';
import { loadEnv } from '../../src/config/env';
import {
  createAuthenticatedAdmin,
  createAuthenticatedUser,
  futureDateIso,
} from '../helpers/testAuth';

describe('System, Validation, Swagger & Edge Cases', () => {
  it('returns 200 on /api/v1/health and serves OpenAPI JSON at /api/docs.json', async () => {
    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body.data.status).toBe('ok');

    const docs = await request(app).get('/api/docs.json');
    expect(docs.status).toBe(200);
    expect(docs.body.openapi).toBe('3.0.3');

    const unknown = await request(app).get('/api/v1/non-existent');
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('validates environment configuration strictly', () => {
    expect(() =>
      loadEnv({ NODE_ENV: 'production', JWT_SECRET: 'short' } as unknown as NodeJS.ProcessEnv),
    ).toThrow();

    expect(() =>
      loadEnv({ NODE_ENV: 'invalid' } as unknown as NodeJS.ProcessEnv),
    ).toThrow();

    const ok = loadEnv({
      NODE_ENV: 'development',
      PORT: '5000',
      JWT_SECRET: 'a-very-strong-secret-key-with-32-chars',
    } as unknown as NodeJS.ProcessEnv);
    expect(ok.PORT).toBe(5000);
  });

  it('handles date range, venue filters, admin listing with archived events, and 404/400 booking edge cases', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const { agent: user } = await createAuthenticatedUser();

    const date1 = futureDateIso(15);
    const date2 = futureDateIso(45);

    const e1 = await admin.post('/api/v1/events').send({
      name: 'Goa Sunset Concert',
      description: 'Live coastal concert in Panjim with open-air stage.',
      category: 'concert',
      venue: 'Bayview Foundry',
      city: 'Goa',
      date: date1,
      ticketPricePaise: 150000,
      totalSeats: 100,
    });
    const e2 = await admin.post('/api/v1/events').send({
      name: 'Pune Tech Summit',
      description: 'Annual software architecture and engineering summit in Pune.',
      category: 'conference',
      venue: 'Hinjewadi Convention Hall',
      city: 'Pune',
      date: date2,
      ticketPricePaise: 300000,
      totalSeats: 200,
    });

    // Date range filter
    const dateFrom = futureDateIso(10).slice(0, 10);
    const dateTo = futureDateIso(25).slice(0, 10);
    const rangeRes = await request(app).get(
      `/api/v1/events/search?dateFrom=${dateFrom}&dateTo=${dateTo}&venue=Bayview`,
    );
    expect(rangeRes.status).toBe(200);
    expect(rangeRes.body.data.events).toHaveLength(1);
    expect(rangeRes.body.data.events[0].city).toBe('Goa');

    // Archive e2 and verify admin listing with includeArchived=true returns both
    await admin.delete(`/api/v1/events/${e2.body.data.event.id}`);
    const adminList = await admin.get('/api/v1/admin/events?includeArchived=true');
    expect(adminList.status).toBe(200);
    expect(adminList.body.data.events).toHaveLength(2);

    // Invalid IDs & missing resources
    const fakeId = new mongoose.Types.ObjectId().toString();
    expect((await request(app).get(`/api/v1/events/${fakeId}`)).status).toBe(404);
    expect((await user.post(`/api/v1/events/${fakeId}/book`).send({ tickets: 1 })).status).toBe(404);
    expect((await user.post('/api/v1/events/bad-id/book').send({ tickets: 1 })).status).toBe(400);
    expect((await user.get('/api/v1/bookings/bad-id')).status).toBe(400);
    expect((await user.get(`/api/v1/bookings/${fakeId}`)).status).toBe(404);
    expect((await user.post('/api/v1/bookings/bad-id/cancel')).status).toBe(400);
    expect((await user.post(`/api/v1/bookings/${fakeId}/cancel`)).status).toBe(404);

    // Empty bookings list for new user
    const emptyBookings = await user.get('/api/v1/bookings/me');
    expect(emptyBookings.status).toBe(200);
    expect(emptyBookings.body.data.bookings).toEqual([]);

    // Ensure e1 can still be updated with a new future date when 0 bookings exist
    const updateDate = await admin
      .put(`/api/v1/events/${e1.body.data.event.id}`)
      .send({ date: futureDateIso(20) });
    expect(updateDate.status).toBe(200);
  });
});
