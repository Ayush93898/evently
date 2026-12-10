import { CookieOptions, NextFunction, Request, Response } from 'express';
import { AUTH_COOKIE_NAME } from '../../middleware/auth';
import { sendSuccess } from '../../utils/response';
import { getUserById, loginUser, registerUser } from './auth.service';
import { loginSchema, registerSchema } from './auth.validator';

function getAuthCookieOptions(): CookieOptions {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

export async function registerHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = registerSchema.parse(req.body);
    const { user, token } = await registerUser(parsed);
    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    sendSuccess(res, { user }, 201);
  } catch (err) {
    next(err);
  }
}

export async function loginHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = loginSchema.parse(req.body);
    const { user, token } = await loginUser(parsed);
    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    sendSuccess(res, { user }, 200);
  } catch (err) {
    next(err);
  }
}

export async function logoutHandler(_req: Request, res: Response): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
  });
  sendSuccess(res, { message: 'Logged out successfully.' }, 200);
}

export async function meHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await getUserById(req.user!.id);
    sendSuccess(res, { user }, 200);
  } catch (err) {
    next(err);
  }
}
