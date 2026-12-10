import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { ForbiddenError } from '../utils/errors';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function csrfOriginProtection(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method) || process.env.NODE_ENV === 'test') {
    return next();
  }

  const origin = req.header('origin');
  const host = req.header('host');

  if (!origin) {
    return next();
  }

  const allowedOrigins = new Set<string>([env.CLIENT_ORIGIN]);
  if (host) {
    allowedOrigins.add(`http://${host}`);
    allowedOrigins.add(`https://${host}`);
  }

  if (!allowedOrigins.has(origin)) {
    return next(new ForbiddenError('Invalid request origin.', 'INVALID_ORIGIN'));
  }

  return next();
}
