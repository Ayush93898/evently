import { z } from 'zod';

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(8, 'Idempotency key must be at least 8 characters.')
  .max(128, 'Idempotency key must not exceed 128 characters.')
  .regex(
    /^[a-zA-Z0-9_-]+$/,
    'Idempotency key may only contain letters, numbers, hyphens, and underscores.',
  );

export const createBookingSchema = z.object({
  tickets: z
    .number({ required_error: 'Ticket quantity is required.' })
    .int('Ticket quantity must be a whole number.')
    .min(1, 'You must book at least 1 ticket.')
    .max(10, 'Maximum 10 tickets per booking.'),
  idempotencyKey: idempotencyKeySchema.optional(),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
