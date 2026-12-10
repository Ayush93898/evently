import { z } from 'zod';

export const createBookingSchema = z.object({
  tickets: z
    .number({ required_error: 'Ticket quantity is required.' })
    .int('Ticket quantity must be a whole number.')
    .min(1, 'You must book at least 1 ticket.')
    .max(10, 'Maximum 10 tickets per booking.'),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
