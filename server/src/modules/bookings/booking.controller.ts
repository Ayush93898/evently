import { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import {
  cancelBooking,
  createBooking,
  getBookingByIdForUser,
  getUserBookings,
} from './booking.service';
import { createBookingSchema, idempotencyKeySchema } from './booking.validator';

export async function bookEventHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsedBody = createBookingSchema.parse(req.body);
    const headerKeyRaw = req.header('Idempotency-Key');
    const idempotencyKey =
      headerKeyRaw !== undefined
        ? idempotencyKeySchema.parse(headerKeyRaw)
        : parsedBody.idempotencyKey;

    const { booking, idempotentReplay } = await createBooking(
      req.user!.id,
      req.params.eventId,
      parsedBody.tickets,
      idempotencyKey,
    );

    if (idempotentReplay) {
      res.setHeader('Idempotency-Replayed', 'true');
      sendSuccess(res, { booking }, 200);
      return;
    }

    sendSuccess(res, { booking }, 201);
  } catch (err) {
    next(err);
  }
}

export async function myBookingsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const bookings = await getUserBookings(req.user!.id);
    sendSuccess(res, { bookings }, 200);
  } catch (err) {
    next(err);
  }
}

export async function getBookingHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const booking = await getBookingByIdForUser(req.params.bookingId, req.user!.id, req.user!.role);
    sendSuccess(res, { booking }, 200);
  } catch (err) {
    next(err);
  }
}

export async function cancelBookingHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const booking = await cancelBooking(req.params.bookingId, req.user!.id);
    sendSuccess(res, { booking }, 200);
  } catch (err) {
    next(err);
  }
}
