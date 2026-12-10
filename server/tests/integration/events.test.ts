import request from 'supertest';
import { app } from '../../src/app';
import {
  createAuthenticatedAdmin,
  createAuthenticatedUser,
  futureDateIso,
} from '../helpers/testAuth';

describe('Events CRUD, Search, Filtering, Seat Management & Archive (/api/v1/events)', () => {
  const sampleEventPayload = () => ({
    name: 'Midnight Echoes: India Arena Tour',
    artist: 'Midnight Echoes',
    description: 'Open-air 360-degree lighting rig and full live brass section in Mumbai.',
    category: 'concert' as const,
    venue: 'Jio World Garden, BKC',
    city: 'Mumbai',
    date: futureDateIso(30),
    ticketPricePaise: 249900,
    totalSeats: 300,
    imageUrl: 'https://images.evently.in/events/midnight-echoes.jpg',
  });

  it('allows admin to create an event and initializes availableSeats === totalSeats', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const res = await admin.post('/api/v1/events').send(sampleEventPayload());

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.event).toMatchObject({
      name: 'Midnight Echoes: India Arena Tour',
      artist: 'Midnight Echoes',
      category: 'concert',
      city: 'Mumbai',
      ticketPricePaise: 249900,
      totalSeats: 300,
      availableSeats: 300,
    });
    expect(res.body.data.event.eventCode).toMatch(/^EVT-/);
  });

  it('blocks non-admin and unauthenticated users from creating events', async () => {
    const { agent: user } = await createAuthenticatedUser();
    const resUser = await user.post('/api/v1/events').send(sampleEventPayload());
    expect(resUser.status).toBe(403);

    const resAnon = await request(app).post('/api/v1/events').send(sampleEventPayload());
    expect(resAnon.status).toBe(401);
  });

  it('rejects invalid event data, past event dates, and duplicate eventCode', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();

    const pastRes = await admin
      .post('/api/v1/events')
      .send({ ...sampleEventPayload(), date: new Date(Date.now() - 86400000).toISOString() });
    expect(pastRes.status).toBe(400);

    const badPrice = await admin
      .post('/api/v1/events')
      .send({ ...sampleEventPayload(), ticketPricePaise: -100 });
    expect(badPrice.status).toBe(400);

    const badSeats = await admin
      .post('/api/v1/events')
      .send({ ...sampleEventPayload(), totalSeats: 0 });
    expect(badSeats.status).toBe(400);

    const first = await admin
      .post('/api/v1/events')
      .send({ ...sampleEventPayload(), eventCode: 'EVT-MUM-999' });
    expect(first.status).toBe(201);

    const dup = await admin
      .post('/api/v1/events')
      .send({ ...sampleEventPayload(), eventCode: 'EVT-MUM-999' });
    expect(dup.status).toBe(409);
  });

  it('supports search by name/artist/venue/city, combined filters, sorting, and pagination', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();

    await admin.post('/api/v1/events').send({
      ...sampleEventPayload(),
      name: 'Midnight Echoes Live',
      artist: 'Midnight Echoes',
      category: 'concert',
      venue: 'Jio World Garden',
      city: 'Mumbai',
      date: futureDateIso(20),
      ticketPricePaise: 249900,
    });

    await admin.post('/api/v1/events').send({
      ...sampleEventPayload(),
      name: 'India Systems & Design Summit',
      artist: 'Systems Guild',
      category: 'conference',
      venue: 'BIEC Exhibition Centre',
      city: 'Bengaluru',
      date: futureDateIso(45),
      ticketPricePaise: 450000,
    });

    await admin.post('/api/v1/events').send({
      ...sampleEventPayload(),
      name: 'The Glass Courtyard',
      artist: 'Prithvi Ensemble',
      category: 'theatre',
      venue: 'Prithvi Theatre',
      city: 'Mumbai',
      date: futureDateIso(10),
      ticketPricePaise: 95000,
    });

    // Search by artist
    const byArtist = await request(app).get('/api/v1/events/search?q=Prithvi');
    expect(byArtist.status).toBe(200);
    expect(byArtist.body.data.events).toHaveLength(1);
    expect(byArtist.body.data.events[0].name).toBe('The Glass Courtyard');

    // Search by city + category
    const combined = await request(app).get('/api/v1/events/search?city=Mumbai&category=concert');
    expect(combined.status).toBe(200);
    expect(combined.body.data.events).toHaveLength(1);
    expect(combined.body.data.events[0].name).toBe('Midnight Echoes Live');

    // Sort price_desc
    const sorted = await request(app).get('/api/v1/events/search?sort=price_desc');
    expect(sorted.status).toBe(200);
    expect(sorted.body.data.events.map((e: { ticketPricePaise: number }) => e.ticketPricePaise)).toEqual([
      450000, 249900, 95000,
    ]);

    // Pagination
    const page1 = await request(app).get('/api/v1/events?page=1&limit=2&sort=date_asc');
    expect(page1.status).toBe(200);
    expect(page1.body.data.events).toHaveLength(2);
    expect(page1.body.meta).toMatchObject({ page: 1, limit: 2, total: 3, totalPages: 2 });
  });

  it('retrieves event detail by ID, updates metadata without altering seats, adds seats atomically, and soft-archives', async () => {
    const { agent: admin } = await createAuthenticatedAdmin();
    const created = await admin.post('/api/v1/events').send(sampleEventPayload());
    const eventId = created.body.data.event.id as string;

    // Detail retrieval
    const detail = await request(app).get(`/api/v1/events/${eventId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.event.id).toBe(eventId);

    const invalidId = await request(app).get('/api/v1/events/not-an-id');
    expect(invalidId.status).toBe(400);

    // Generic update must NOT alter seat counts
    const updated = await admin.put(`/api/v1/events/${eventId}`).send({
      name: 'Midnight Echoes: Deluxe Edition',
      totalSeats: 9999,
      availableSeats: 9999,
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.event.name).toBe('Midnight Echoes: Deluxe Edition');
    expect(updated.body.data.event.totalSeats).toBe(300);
    expect(updated.body.data.event.availableSeats).toBe(300);

    // Add seats atomically increments totalSeats & availableSeats
    const added = await admin.post(`/api/v1/events/${eventId}/add-seats`).send({ seats: 50 });
    expect(added.status).toBe(200);
    expect(added.body.data.event.totalSeats).toBe(350);
    expect(added.body.data.event.availableSeats).toBe(350);

    const badAdd = await admin.post(`/api/v1/events/${eventId}/add-seats`).send({ seats: -10 });
    expect(badAdd.status).toBe(400);

    // Soft archive excludes from public discovery
    const archived = await admin.delete(`/api/v1/events/${eventId}`);
    expect(archived.status).toBe(200);

    const publicList = await request(app).get('/api/v1/events');
    expect(publicList.body.data.events).toHaveLength(0);

    // Admin summary & list still accessible to admin, blocked for user
    const summary = await admin.get('/api/v1/admin/dashboard/summary');
    expect(summary.status).toBe(200);
    expect(summary.body.data.totalEvents).toBe(1);

    const { agent: user } = await createAuthenticatedUser();
    const userSummary = await user.get('/api/v1/admin/dashboard/summary');
    expect(userSummary.status).toBe(403);
  });
});
