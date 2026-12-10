import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../../config/env';
import { ConflictError, UnauthorizedError } from '../../utils/errors';
import { PublicUser, toPublicUser, UserModel, UserRole } from './user.model';
import { LoginInput, RegisterInput } from './auth.validator';

const BCRYPT_ROUNDS = 10;

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
}

export function signAuthToken(userId: string, role: UserRole): string {
  const secret = process.env.JWT_SECRET || env.JWT_SECRET;
  const expiresIn = (process.env.JWT_EXPIRES_IN || env.JWT_EXPIRES_IN) as SignOptions['expiresIn'];
  return jwt.sign({ sub: userId, role }, secret, { expiresIn });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  const secret = process.env.JWT_SECRET || env.JWT_SECRET;
  const decoded = jwt.verify(token, secret) as jwt.JwtPayload;
  if (
    !decoded ||
    typeof decoded.sub !== 'string' ||
    (decoded.role !== 'user' && decoded.role !== 'admin')
  ) {
    throw new UnauthorizedError('Invalid authentication token.', 'INVALID_TOKEN');
  }
  return { sub: decoded.sub, role: decoded.role };
}

export async function registerUser(
  input: RegisterInput,
): Promise<{ user: PublicUser; token: string }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await UserModel.findOne({ email: normalizedEmail }).lean();
  if (existing) {
    throw new ConflictError('An account with this email already exists.', 'EMAIL_ALREADY_EXISTS');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const created = await UserModel.create({
    name: input.name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: 'user',
  });

  const user = toPublicUser(created);
  const token = signAuthToken(user.id, user.role);
  return { user, token };
}

export async function loginUser(input: LoginInput): Promise<{ user: PublicUser; token: string }> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await UserModel.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (!existing) {
    throw new UnauthorizedError('Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const isMatch = await bcrypt.compare(input.password, existing.passwordHash);
  if (!isMatch) {
    throw new UnauthorizedError('Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const user = toPublicUser(existing);
  const token = signAuthToken(user.id, user.role);
  return { user, token };
}

export async function getUserById(userId: string): Promise<PublicUser> {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw new UnauthorizedError('User account no longer exists.', 'UNAUTHORIZED');
  }
  return toPublicUser(user);
}
