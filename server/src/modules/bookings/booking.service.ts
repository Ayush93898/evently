import crypto from 'crypto';
import mongoose from 'mongoose';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors';
import { EventModel, IEvent, SerializedEvent, serializeEvent } from '../events/event.model';
import { BookingModel, BookingStatus, IBooking } from './booking.model';

export interface SerializedBooking {
  id: string;
  bookingReference: string;
  userId: string;
  eventId: string;
  tickets: number;
  ticketPriceAtBookingPaise: number;
  totalPricePaise: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
  event: SerializedEvent | null;
}

function generateBookingReference(city: string): string {
  const cityCode = city
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 3)
    .toUpperCase()
    .padEnd(3, 'X');
  const digits = Math.floor(1000 + Math.random() * 9000);
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase().slice(0, 3);
  return `EVT-${digits}-${cityCode}${rand}`;
}

function serializeBooking(booking: IBooking, eventDoc: IEvent | null): SerializedBooking {
  return {
    id: booking._id.toString(),
    bookingReference: booking.bookingReference,
    userId: booking.userId.toString(),
    eventId: booking.eventId.toString(),
    tickets: booking.tickets,
    ticketPriceAtBookingPaise: booking.ticketPriceAtBookingPaise,
    totalPricePaise: booking.totalPricePaise,
    status: booking.status,
    bookedAt: booking.bookedAt.toISOString(),
    cancelledAt: booking.cancelledAt ? booking.cancelledAt.toISOString() : null,
    event: eventDoc ? serializeEvent(eventDoc) : null,
  };
}

function isTransientMongoError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const mongoErr = err as { code?: number; errorLabels?: string[] };
  return (
    mongoErr.code === 112 ||
    (Array.isArray(mongoErr.errorLabels) &&
      (mongoErr.errorLabels.includes('TransientTransactionError') ||
        mongoErr.errorLabels.includes('UnknownTransactionCommitResult')))
  );
}

async function runInTransaction<T>(
  fn: (session: mongoose.ClientSession) => Promise<T>,
): Promise<T> {
  const maxRetries = 5;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const session = await mongoose.startSession();
    try {
      let result!: T;
      await session.withTransaction(async () => {
        result = await fn(session);
      });
      return result;
    } catch (err) {
      lastError = err;
      if (isTransientMongoError(err) && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 25 * attempt));
        continue;
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }

  throw lastError;
}

export async function createBooking(
  userId: string,
  eventId: string,
  tickets: number,
): Promise<SerializedBooking> {
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    throw new BadRequestError('Invalid event ID format.', 'INVALID_EVENT_ID');
  }

  return runInTransaction(async (session) => {
    const now = new Date();

    // Conditional atomic seat reservation inside the transaction
    const reservedEvent = await EventModel.findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(eventId),
        deletedAt: null,
        date: { $gt: now },
        availableSeats: { $gte: tickets },
      },
      { $inc: { availableSeats: -tickets } },
      { new: true, session },
    );

    if (!reservedEvent) {
      // Determine exact failure reason for a clear client error code
      const existing = await EventModel.findById(eventId).session(session);
      if (!existing) {
        throw new NotFoundError('Event not found.', 'EVENT_NOT_FOUND');
      }
      if (existing.deletedAt !== null) {
        throw new ConflictError(
          'This event has been archived and is no longer bookable.',
          'EVENT_ARCHIVED',
        );
      }
      if (existing.date.getTime() <= now.getTime()) {
        throw new ConflictError(
          'This event has already started. Bookings are closed.',
          'EVENT_ALREADY_STARTED',
        );
      }
      throw new ConflictError(
        existing.availableSeats === 0
          ? 'This event is sold out.'
          : `Only ${existing.availableSeats} seat${existing.availableSeats === 1 ? '' : 's'} remaining.`,
        'INSUFFICIENT_SEATS',
      );
    }

    // Server-authoritative price calculation & snapshot
    const ticketPriceAtBookingPaise = reservedEvent.ticketPricePaise;
    const totalPricePaise = ticketPriceAtBookingPaise * tickets;
    const bookingReference = generateBookingReference(reservedEvent.city);

    const [createdBooking] = await BookingModel.create(
      [
        {
          bookingReference,
          userId: new mongoose.Types.ObjectId(userId),
          eventId: reservedEvent._id,
          tickets,
          ticketPriceAtBookingPaise,
          totalPricePaise,
          status: 'confirmed',
          bookedAt: now,
          cancelledAt: null,
        },
      ],
      { session },
    );

    return serializeBooking(createdBooking, reservedEvent);
  });
}

export async function getUserBookings(userId: string): Promise<SerializedBooking[]> {
  const bookings = await BookingModel.find({ userId: new mongoose.Types.ObjectId(userId) }).sort({
    bookedAt: -1,
  });

  if (bookings.length === 0) {
    return [];
  }

  const eventIds = [...new Set(bookings.map((b) => b.eventId.toString()))];
  const events = await EventModel.find({ _id: { $in: eventIds } });
  const eventMap = new Map<string, IEvent>(events.map((e) => [e._id.toString(), e]));

  return bookings.map((b) => serializeBooking(b, eventMap.get(b.eventId.toString()) ?? null));
}

export async function getBookingByIdForUser(
  bookingId: string,
  userId: string,
  userRole: 'user' | 'admin',
): Promise<SerializedBooking> {
  if (!mongoose.Types.ObjectId.isValid(bookingId)) {
    throw new BadRequestError('Invalid booking ID format.', 'INVALID_BOOKING_ID');
  }

  const booking = await BookingModel.findById(bookingId);
  if (!booking) {
    throw new NotFoundError('Booking not found.', 'BOOKING_NOT_FOUND');
  }

  if (booking.userId.toString() !== userId && userRole !== 'admin') {
    throw new ForbiddenError('You do not have access to this booking.', 'BOOKING_FORBIDDEN');
  }

  const event = await EventModel.findById(booking.eventId);
  return serializeBooking(booking, event);
}

export async function cancelBooking(bookingId: string, userId: string): Promise<SerializedBooking> {
  if (!mongoose.Types.ObjectId.isValid(bookingId)) {
    throw new BadRequestError('Invalid booking ID format.', 'INVALID_BOOKING_ID');
  }

  return runInTransaction(async (session) => {
    const existing = await BookingModel.findById(bookingId).session(session);
    if (!existing) {
      throw new NotFoundError('Booking not found.', 'BOOKING_NOT_FOUND');
    }

    if (existing.userId.toString() !== userId) {
      throw new ForbiddenError(
        'Only the booking owner can cancel this booking.',
        'BOOKING_FORBIDDEN',
      );
    }

    if (existing.status === 'cancelled') {
      throw new ConflictError(
        'This booking has already been cancelled.',
        'BOOKING_ALREADY_CANCELLED',
      );
    }

    const event = await EventModel.findById(existing.eventId).session(session);
    if (!event) {
      throw new NotFoundError('Associated event not found.', 'EVENT_NOT_FOUND');
    }

    const now = new Date();
    if (event.date.getTime() <= now.getTime()) {
      throw new ConflictError(
        'Bookings cannot be cancelled after the event has started.',
        'EVENT_ALREADY_STARTED',
      );
    }

    // Conditional atomic transition confirmed -> cancelled
    const updatedBooking = await BookingModel.findOneAndUpdate(
      {
        _id: existing._id,
        userId: new mongoose.Types.ObjectId(userId),
        status: 'confirmed',
      },
      {
        $set: {
          status: 'cancelled',
          cancelledAt: now,
        },
      },
      { new: true, session },
    );

    if (!updatedBooking) {
      throw new ConflictError(
        'This booking has already been cancelled.',
        'BOOKING_ALREADY_CANCELLED',
      );
    }

    // Restore seats exactly once inside the same transaction
    const updatedEvent = await EventModel.findOneAndUpdate(
      { _id: event._id },
      { $inc: { availableSeats: updatedBooking.tickets } },
      { new: true, session },
    );

    return serializeBooking(updatedBooking, updatedEvent ?? event);
  });
}
