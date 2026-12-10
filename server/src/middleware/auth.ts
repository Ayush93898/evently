import { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../utils/errors';
import { verifyAuthToken } from '../modules/auth/auth.service';
import { UserModel } from '../modules/auth/user.model';

export const AUTH_COOKIE_NAME = 'evently_token';

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  return null;
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractToken(req);
    if (!token) {
      throw new UnauthorizedError('Authentication required.', 'UNAUTHORIZED');
    }

    let payload;
    try {
      payload = verifyAuthToken(token);
    } catch {
      throw new UnauthorizedError('Invalid or expired authentication token.', 'INVALID_TOKEN');
    }

    const user = await UserModel.findById(payload.sub);
    if (!user) {
      throw new UnauthorizedError('Authentication required.', 'UNAUTHORIZED');
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
    };
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    return next(new UnauthorizedError('Authentication required.', 'UNAUTHORIZED'));
  }
  if (req.user.role !== 'admin') {
    return next(new ForbiddenError('Administrator privileges are required.', 'ADMIN_REQUIRED'));
  }
  return next();
}
