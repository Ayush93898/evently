export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'EVENTLY API',
    version: '1.0.0',
    description:
      'Production-grade Event Ticket Booking System API with MongoDB replica-set transactions, HttpOnly JWT cookie authentication, and role-based access control.',
  },
  servers: [{ url: '/api/v1', description: 'API v1' }],
  tags: [
    { name: 'System', description: 'Health and service diagnostics' },
    { name: 'Auth', description: 'Authentication and session management' },
    { name: 'Events', description: 'Public event discovery and search' },
    { name: 'Bookings', description: 'Transactional ticket booking and cancellation' },
    { name: 'Admin', description: 'Administrator event management and analytics' },
  ],
  components: {
    securitySchemes: {
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'evently_token',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'INSUFFICIENT_SEATS' },
              message: { type: 'string', example: 'Not enough seats are available.' },
            },
          },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          email: { type: 'string', format: 'email' },
          role: { type: 'string', enum: ['user', 'admin'] },
        },
      },
      Event: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          eventCode: { type: 'string', example: 'EVT-MUM-018' },
          name: { type: 'string' },
          artist: { type: 'string' },
          description: { type: 'string' },
          category: { type: 'string', enum: ['concert', 'conference', 'sports', 'theatre'] },
          venue: { type: 'string' },
          city: { type: 'string' },
          date: { type: 'string', format: 'date-time' },
          ticketPricePaise: { type: 'integer', example: 249900 },
          totalSeats: { type: 'integer', example: 3000 },
          availableSeats: { type: 'integer', example: 184 },
          imageUrl: { type: 'string', format: 'uri' },
          deletedAt: { type: 'string', format: 'date-time', nullable: true },
        },
      },
      Booking: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          bookingReference: { type: 'string', example: 'EVT-8492-MUM' },
          userId: { type: 'string' },
          eventId: { type: 'string' },
          tickets: { type: 'integer', example: 2 },
          ticketPriceAtBookingPaise: { type: 'integer', example: 249900 },
          totalPricePaise: { type: 'integer', example: 499800 },
          status: { type: 'string', enum: ['confirmed', 'cancelled'] },
          bookedAt: { type: 'string', format: 'date-time' },
          cancelledAt: { type: 'string', format: 'date-time', nullable: true },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'API health check',
        responses: { '200': { description: 'Service is healthy' } },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new user account',
        responses: {
          '201': { description: 'User registered and HttpOnly cookie set' },
          '400': { description: 'Validation error' },
          '409': { description: 'Email already exists' },
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Log in and set HttpOnly JWT cookie',
        responses: {
          '200': { description: 'Login successful' },
          '401': { description: 'Invalid credentials' },
        },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Clear authentication cookie',
        responses: { '200': { description: 'Logged out' } },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get currently authenticated user',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': { description: 'Authenticated user profile' },
          '401': { description: 'Unauthenticated' },
        },
      },
    },
    '/events': {
      get: {
        tags: ['Events'],
        summary: 'List active events with pagination, filtering, and sorting',
        responses: { '200': { description: 'Paginated event list' } },
      },
      post: {
        tags: ['Admin'],
        summary: 'Create a new event (Admin only)',
        security: [{ cookieAuth: [] }],
        responses: {
          '201': { description: 'Event created' },
          '400': { description: 'Validation error' },
          '403': { description: 'Admin role required' },
          '409': { description: 'Duplicate event code' },
        },
      },
    },
    '/events/search': {
      get: {
        tags: ['Events'],
        summary: 'Search active events by query, category, city, venue, and date range',
        responses: { '200': { description: 'Matching events' } },
      },
    },
    '/events/{id}': {
      get: {
        tags: ['Events'],
        summary: 'Get event details by ID',
        responses: {
          '200': { description: 'Event details' },
          '404': { description: 'Event not found' },
        },
      },
      put: {
        tags: ['Admin'],
        summary: 'Update event metadata (Admin only; cannot modify seat counts)',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': { description: 'Event updated' },
          '409': { description: 'Date change blocked by confirmed bookings' },
        },
      },
      delete: {
        tags: ['Admin'],
        summary: 'Soft-archive an event (Admin only)',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': { description: 'Event archived' },
          '409': { description: 'Blocked by confirmed bookings' },
        },
      },
    },
    '/events/{id}/add-seats': {
      post: {
        tags: ['Admin'],
        summary: 'Atomically add seats to totalSeats and availableSeats (Admin only)',
        security: [{ cookieAuth: [] }],
        responses: { '200': { description: 'Seats added' } },
      },
    },
    '/events/{eventId}/book': {
      post: {
        tags: ['Bookings'],
        summary: 'Atomically reserve seats and create a confirmed booking',
        security: [{ cookieAuth: [] }],
        responses: {
          '201': { description: 'Booking confirmed' },
          '400': { description: 'Invalid ticket quantity' },
          '401': { description: 'Authentication required' },
          '409': { description: 'Insufficient seats, archived, or past event' },
        },
      },
    },
    '/bookings/me': {
      get: {
        tags: ['Bookings'],
        summary: 'List authenticated user bookings',
        security: [{ cookieAuth: [] }],
        responses: { '200': { description: 'User bookings list' } },
      },
    },
    '/bookings/{bookingId}': {
      get: {
        tags: ['Bookings'],
        summary: 'Get a specific booking owned by the current user',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': { description: 'Booking detail' },
          '403': { description: 'Not the booking owner' },
          '404': { description: 'Booking not found' },
        },
      },
    },
    '/bookings/{bookingId}/cancel': {
      post: {
        tags: ['Bookings'],
        summary: 'Atomically cancel a confirmed booking and restore seats',
        security: [{ cookieAuth: [] }],
        responses: {
          '200': { description: 'Booking cancelled' },
          '403': { description: 'Not the booking owner' },
          '409': { description: 'Already cancelled or event already started' },
        },
      },
    },
    '/admin/events': {
      get: {
        tags: ['Admin'],
        summary: 'List events for admin console (supports includeArchived=true)',
        security: [{ cookieAuth: [] }],
        responses: { '200': { description: 'Admin events list' } },
      },
    },
    '/admin/dashboard/summary': {
      get: {
        tags: ['Admin'],
        summary: 'Get database-backed admin dashboard summary metrics',
        security: [{ cookieAuth: [] }],
        responses: { '200': { description: 'Dashboard metrics' } },
      },
    },
  },
};
