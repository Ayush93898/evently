import { z } from 'zod';

const httpUrlSchema = z
  .string()
  .trim()
  .url('imageUrl must be a valid URL.')
  .refine(
    (val) => val.startsWith('http://') || val.startsWith('https://'),
    'imageUrl must use http:// or https:// protocol.',
  );

export const categoryEnum = z.enum(['concert', 'conference', 'sports', 'theatre']);

export const createEventSchema = z.object({
  eventCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{4,30}$/, 'Event code must be 4-30 uppercase letters, digits, or hyphens.')
    .optional(),
  name: z.string().trim().min(2, 'Event name is required.').max(160),
  artist: z.string().trim().max(120).optional().or(z.literal('')),
  description: z.string().trim().min(10, 'Description must be at least 10 characters.').max(3000),
  category: categoryEnum,
  venue: z.string().trim().min(2, 'Venue is required.').max(200),
  city: z.string().trim().min(2, 'City is required.').max(100),
  date: z
    .string()
    .datetime({ offset: true })
    .or(z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date format.'))
    .transform((v) => new Date(v))
    .refine((d) => d.getTime() > Date.now(), 'Event date must be in the future.'),
  ticketPricePaise: z.number().int('ticketPricePaise must be an integer.').min(0),
  totalSeats: z
    .number()
    .int('totalSeats must be an integer.')
    .min(1, 'Total seats must be at least 1.'),
  imageUrl: httpUrlSchema.optional().or(z.literal('')),
});

// Generic update explicitly strips/forbids totalSeats & availableSeats changes
export const updateEventSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  artist: z.string().trim().max(120).optional().or(z.literal('')),
  description: z.string().trim().min(10).max(3000).optional(),
  category: categoryEnum.optional(),
  venue: z.string().trim().min(2).max(200).optional(),
  city: z.string().trim().min(2).max(100).optional(),
  date: z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date format.')
    .transform((v) => new Date(v))
    .optional(),
  ticketPricePaise: z.number().int().min(0).optional(),
  imageUrl: httpUrlSchema.optional().or(z.literal('')),
});

export const addSeatsSchema = z.object({
  seats: z
    .number({ required_error: 'Number of seats is required.' })
    .int('Seats must be a whole number.')
    .min(1, 'Must add at least 1 seat.')
    .max(100000, 'Cannot add more than 100,000 seats in a single operation.'),
});

export const searchEventsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: categoryEnum.optional(),
  city: z.string().trim().max(100).optional(),
  venue: z.string().trim().max(200).optional(),
  dateFrom: z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid dateFrom format.')
    .optional(),
  dateTo: z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid dateTo format.')
    .optional(),
  sort: z.enum(['date_asc', 'price_asc', 'price_desc']).default('date_asc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  includeArchived: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type SearchEventsQuery = z.infer<typeof searchEventsQuerySchema>;
