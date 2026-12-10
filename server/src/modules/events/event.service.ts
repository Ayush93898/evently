import crypto from 'crypto';
import mongoose, { FilterQuery, SortOrder } from 'mongoose';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors';
import { PaginationMeta } from '../../utils/response';
import { BookingModel } from '../bookings/booking.model';
import { EventModel, IEvent, SerializedEvent, serializeEvent } from './event.model';
import { CreateEventInput, SearchEventsQuery, UpdateEventInput } from './event.validator';

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function generateEventCode(city: string): string {
  const prefix = city
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 3)
    .toUpperCase()
    .padEnd(3, 'X');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  const num = Math.floor(100 + Math.random() * 900);
  return `EVT-${prefix}-${num}${suffix.slice(0, 2)}`;
}

function ensureValidObjectId(id: string): void {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new BadRequestError('Invalid event ID format.', 'INVALID_EVENT_ID');
  }
}

export async function createEvent(
  input: CreateEventInput,
  adminUserId: string,
): Promise<SerializedEvent> {
  const eventCode = input.eventCode || generateEventCode(input.city);

  const existingCode = await EventModel.findOne({ eventCode }).lean();
  if (existingCode) {
    throw new ConflictError(`Event code "${eventCode}" is already in use.`, 'DUPLICATE_EVENT_CODE');
  }

  const created = await EventModel.create({
    eventCode,
    name: input.name,
    artist: input.artist || undefined,
    description: input.description,
    category: input.category,
    venue: input.venue,
    city: input.city,
    date: input.date,
    ticketPricePaise: input.ticketPricePaise,
    totalSeats: input.totalSeats,
    availableSeats: input.totalSeats,
    imageUrl: input.imageUrl || undefined,
    createdBy: new mongoose.Types.ObjectId(adminUserId),
    deletedAt: null,
  });

  return serializeEvent(created);
}

export async function searchEvents(
  query: SearchEventsQuery,
  options: { allowArchived?: boolean } = {},
): Promise<{ events: SerializedEvent[]; meta: PaginationMeta }> {
  const filter: FilterQuery<IEvent> = {};

  if (!options.allowArchived || !query.includeArchived) {
    filter.deletedAt = null;
  }

  if (query.category) {
    filter.category = query.category;
  }

  if (query.city) {
    filter.city = new RegExp(`^${escapeRegex(query.city)}$`, 'i');
  }

  if (query.venue) {
    filter.venue = new RegExp(escapeRegex(query.venue), 'i');
  }

  if (query.dateFrom || query.dateTo) {
    filter.date = {};
    if (query.dateFrom) {
      filter.date.$gte = new Date(query.dateFrom);
    }
    if (query.dateTo) {
      const end = new Date(query.dateTo);
      if (query.dateTo.length === 10) {
        end.setUTCHours(23, 59, 59, 999);
      }
      filter.date.$lte = end;
    }
  }

  if (query.q && query.q.length > 0) {
    const regex = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [
      { name: regex },
      { artist: regex },
      { venue: regex },
      { city: regex },
      { eventCode: regex },
    ];
  }

  const sortMap: Record<SearchEventsQuery['sort'], Record<string, SortOrder>> = {
    date_asc: { date: 1, _id: 1 },
    price_asc: { ticketPricePaise: 1, date: 1 },
    price_desc: { ticketPricePaise: -1, date: 1 },
  };

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    EventModel.find(filter).sort(sortMap[query.sort]).skip(skip).limit(query.limit),
    EventModel.countDocuments(filter),
  ]);

  return {
    events: docs.map(serializeEvent),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getEventById(eventId: string): Promise<SerializedEvent> {
  ensureValidObjectId(eventId);
  const event = await EventModel.findById(eventId);
  if (!event) {
    throw new NotFoundError('Event not found.', 'EVENT_NOT_FOUND');
  }
  return serializeEvent(event);
}

export async function updateEvent(
  eventId: string,
  input: UpdateEventInput,
): Promise<SerializedEvent> {
  ensureValidObjectId(eventId);
  const event = await EventModel.findOne({ _id: eventId, deletedAt: null });
  if (!event) {
    throw new NotFoundError('Event not found.', 'EVENT_NOT_FOUND');
  }

  if (input.date && input.date.getTime() !== event.date.getTime()) {
    const confirmedCount = await BookingModel.countDocuments({
      eventId: event._id,
      status: 'confirmed',
    });
    if (confirmedCount > 0) {
      throw new ConflictError(
        'Cannot change the event date while confirmed bookings exist.',
        'EVENT_HAS_CONFIRMED_BOOKINGS',
      );
    }
    if (input.date.getTime() <= Date.now()) {
      throw new BadRequestError('Updated event date must be in the future.', 'INVALID_DATE');
    }
    event.date = input.date;
  }

  if (input.name !== undefined) event.name = input.name;
  if (input.artist !== undefined) event.artist = input.artist || undefined;
  if (input.description !== undefined) event.description = input.description;
  if (input.category !== undefined) event.category = input.category;
  if (input.venue !== undefined) event.venue = input.venue;
  if (input.city !== undefined) event.city = input.city;
  if (input.ticketPricePaise !== undefined) event.ticketPricePaise = input.ticketPricePaise;
  if (input.imageUrl !== undefined) event.imageUrl = input.imageUrl || undefined;

  await event.save();
  return serializeEvent(event);
}

export async function addSeatsToEvent(eventId: string, seatsToAdd: number): Promise<SerializedEvent> {
  ensureValidObjectId(eventId);

  const updated = await EventModel.findOneAndUpdate(
    { _id: eventId, deletedAt: null },
    { $inc: { totalSeats: seatsToAdd, availableSeats: seatsToAdd } },
    { new: true, runValidators: true },
  );

  if (!updated) {
    throw new NotFoundError('Active event not found.', 'EVENT_NOT_FOUND');
  }

  return serializeEvent(updated);
}

export async function archiveEvent(eventId: string): Promise<SerializedEvent> {
  ensureValidObjectId(eventId);

  const event = await EventModel.findOne({ _id: eventId, deletedAt: null });
  if (!event) {
    throw new NotFoundError('Active event not found.', 'EVENT_NOT_FOUND');
  }

  const confirmedCount = await BookingModel.countDocuments({
    eventId: event._id,
    status: 'confirmed',
  });
  if (confirmedCount > 0) {
    throw new ConflictError(
      'Cannot archive an event that has active confirmed bookings.',
      'EVENT_HAS_CONFIRMED_BOOKINGS',
    );
  }

  event.deletedAt = new Date();
  await event.save();
  return serializeEvent(event);
}

export interface AdminDashboardSummary {
  totalEvents: number;
  activeUpcomingEvents: number;
  archivedEvents: number;
  totalSeats: number;
  availableSeats: number;
  confirmedTickets: number;
}

export async function getAdminDashboardSummary(): Promise<AdminDashboardSummary> {
  const now = new Date();

  const [eventAgg, confirmedAgg] = await Promise.all([
    EventModel.aggregate<{
      totalEvents: number;
      activeUpcomingEvents: number;
      archivedEvents: number;
      totalSeats: number;
      availableSeats: number;
    }>([
      {
        $group: {
          _id: null,
          totalEvents: { $sum: 1 },
          archivedEvents: {
            $sum: { $cond: [{ $ne: ['$deletedAt', null] }, 1, 0] },
          },
          activeUpcomingEvents: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$deletedAt', null] }, { $gt: ['$date', now] }] },
                1,
                0,
              ],
            },
          },
          totalSeats: {
            $sum: { $cond: [{ $eq: ['$deletedAt', null] }, '$totalSeats', 0] },
          },
          availableSeats: {
            $sum: { $cond: [{ $eq: ['$deletedAt', null] }, '$availableSeats', 0] },
          },
        },
      },
    ]),
    BookingModel.aggregate<{ confirmedTickets: number }>([
      { $match: { status: 'confirmed' } },
      { $group: { _id: null, confirmedTickets: { $sum: '$tickets' } } },
    ]),
  ]);

  const stats = eventAgg[0] || {
    totalEvents: 0,
    activeUpcomingEvents: 0,
    archivedEvents: 0,
    totalSeats: 0,
    availableSeats: 0,
  };

  return {
    totalEvents: stats.totalEvents,
    activeUpcomingEvents: stats.activeUpcomingEvents,
    archivedEvents: stats.archivedEvents,
    totalSeats: stats.totalSeats,
    availableSeats: stats.availableSeats,
    confirmedTickets: confirmedAgg[0]?.confirmedTickets ?? 0,
  };
}
