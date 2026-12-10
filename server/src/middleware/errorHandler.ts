import { NextFunction, Request, Response } from 'express';
import { Error as MongooseError } from 'mongoose';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors';
import { sendError } from '../utils/response';

interface MongoDuplicateError extends Error {
  code?: number;
  keyPattern?: Record<string, number>;
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): Response {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid request input.', details);
  }

  if (err instanceof MongooseError.CastError) {
    return sendError(res, 400, 'INVALID_ID', `Invalid identifier for field "${err.path}".`);
  }

  if (err instanceof MongooseError.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Database validation failed.', details);
  }

  const mongoErr = err as MongoDuplicateError;
  if (mongoErr && typeof mongoErr === 'object' && mongoErr.code === 11000) {
    const field = Object.keys(mongoErr.keyPattern || {})[0] || 'resource';
    return sendError(
      res,
      409,
      'DUPLICATE_RESOURCE',
      `A record with this ${field} already exists.`,
    );
  }

  const requestId = req.requestId || 'unknown';
  if (process.env.NODE_ENV !== 'test') {
    console.error(`[${requestId}] Unhandled error:`, err);
  }

  return sendError(
    res,
    500,
    'INTERNAL_SERVER_ERROR',
    'An unexpected server error occurred. Please try again later.',
  );
}
