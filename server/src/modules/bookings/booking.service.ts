import crypto from 'crypto';
import mongoose from 'mongoose';
import {
  isUnknownTransactionCommitResult,
  runInTransaction,
} from '../../database/transaction';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
} from '../../utils/errors';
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

export interface CreateBookingResult {
  booking: SerializedBooking;
  idempotentReplay: boolean;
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

function isDuplicateKeyError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { code?: number }).code === 11000);
}

async function resolveExistingIdempotentBooking(
  userObjectId: mongoose.Types.ObjectId,
  eventObjectId: mongoose.Types.ObjectId,
  idempotencyKey: string,
  tickets: number,
  session?: mongoose.ClientSession,
): Promise<CreateBookingResult | null> {
  const query = BookingModel.findOne({
    userId: userObjectId,
    eventId: eventObjectId,
    idempotencyKey,
  });
  const existing = session ? await query.session(session) : await query;
  if (!existing) {
    return null;
  }

  if (existing.tickets !== tickets) {
    throw new ConflictError(
      'This idempotency key was already used for a different ticket quantity.',
      'IDEMPOTENCY_KEY_CONFLICT',
    );
  }

  const eventQuery = EventModel.findById(existing.eventId);
  const eventDoc = session ? await eventQuery.session(session) : await eventQuery;
  return {
    booking: serializeBooking(existing, eventDoc),
    idempotentReplay: true,
  };
}

export async function createBooking(
  userId: string,
  eventId: string,
  tickets: number,
  idempotencyKey?: string,
): Promise<CreateBookingResult> {
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    throw new BadRequestError('Invalid event ID format.', 'INVALID_EVENT_ID');
  }

  const userObjectId = new mongoose.Types.ObjectId(userId);
  const eventObjectId = new mongoose.Types.ObjectId(eventId);

  try {
    return await runInTransaction(async (session) => {
      if (idempotencyKey) {
        const replay = await resolveExistingIdempotentBooking(
          userObjectId,
          eventObjectId,
          idempotencyKey,
          tickets,
          session,
        );
        if (replay) {
          return replay;
        }
      }

      const now = new Date();

      // Conditional atomic seat reservation inside the transaction
      const reservedEvent = await EventModel.findOneAndUpdate(
        {
          _id: eventObjectId,
          deletedAt: null,
          date: { $gt: now },
          availableSeats: { $gte: tickets },
        },
        { $inc: { availableSeats: -tickets } },
        { new: true, session },
      );

      if (!reservedEvent) {
        const existing = await EventModel.findById(eventObjectId).session(session);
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
            userId: userObjectId,
            eventId: reservedEvent._id,
            tickets,
            ticketPriceAtBookingPaise,
            totalPricePaise,
            status: 'confirmed',
            ...(idempotencyKey ? { idempotencyKey } : {}),
            bookedAt: now,
            cancelledAt: null,
          },
        ],
        { session },
      );

      return {
        booking: serializeBooking(createdBooking, reservedEvent),
        idempotentReplay: false,
      };
    });
  } catch (err) {
    // Handle concurrent duplicate-key race on idempotencyKey without double-booking
    if (idempotencyKey && isDuplicateKeyError(err)) {
      const replay = await resolveExistingIdempotentBooking(
        userObjectId,
        eventObjectId,
        idempotencyKey,
        tickets,
      );
      if (replay) {
        return replay;
      }
    }

    // Handle ambiguous commit outcome safely: never blindly rerun the transaction
    if (isUnknownTransactionCommitResult(err)) {
      if (idempotencyKey) {
        const committed = await resolveExistingIdempotentBooking(
          userObjectId,
          eventObjectId,
          idempotencyKey,
          tickets,
        );
        if (committed) {
          return committed;
        }
      }
      throw new ServiceUnavailableError(
        'Booking commit outcome could not be confirmed. Check My Bookings or retry with the same Idempotency-Key.',
        'AMBIGUOUS_COMMIT_RESULT',
      );
    }

    throw err;
  }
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

  try {
    return await runInTransaction(async (session) => {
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
  } catch (err) {
    if (isUnknownTransactionCommitResult(err)) {
      throw new ServiceUnavailableError(
        'Cancellation commit outcome could not be confirmed. Please refresh My Bookings to verify status.',
        'AMBIGUOUS_COMMIT_RESULT',
      );
    }
    throw err;
  }
}
