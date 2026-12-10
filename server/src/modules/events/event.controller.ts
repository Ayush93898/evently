import { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import {
  addSeatsToEvent,
  archiveEvent,
  createEvent,
  getAdminDashboardSummary,
  getEventById,
  searchEvents,
  updateEvent,
} from './event.service';
import {
  addSeatsSchema,
  createEventSchema,
  searchEventsQuerySchema,
  updateEventSchema,
} from './event.validator';

export async function listEventsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = searchEventsQuerySchema.parse(req.query);
    const { events, meta } = await searchEvents(parsed, { allowArchived: false });
    sendSuccess(res, { events }, 200, meta);
  } catch (err) {
    next(err);
  }
}

export async function getEventHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const event = await getEventById(req.params.id);
    sendSuccess(res, { event }, 200);
  } catch (err) {
    next(err);
  }
}

export async function createEventHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = createEventSchema.parse(req.body);
    const event = await createEvent(parsed, req.user!.id);
    sendSuccess(res, { event }, 201);
  } catch (err) {
    next(err);
  }
}

export async function updateEventHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = updateEventSchema.parse(req.body);
    const event = await updateEvent(req.params.id, parsed);
    sendSuccess(res, { event }, 200);
  } catch (err) {
    next(err);
  }
}

export async function addSeatsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { seats } = addSeatsSchema.parse(req.body);
    const event = await addSeatsToEvent(req.params.id, seats);
    sendSuccess(res, { event }, 200);
  } catch (err) {
    next(err);
  }
}

export async function archiveEventHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const event = await archiveEvent(req.params.id);
    sendSuccess(res, { event }, 200);
  } catch (err) {
    next(err);
  }
}

export async function adminListEventsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = searchEventsQuerySchema.parse(req.query);
    const { events, meta } = await searchEvents(parsed, { allowArchived: true });
    sendSuccess(res, { events }, 200, meta);
  } catch (err) {
    next(err);
  }
}

export async function adminDashboardSummaryHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const summary = await getAdminDashboardSummary();
    sendSuccess(res, summary, 200);
  } catch (err) {
    next(err);
  }
}
