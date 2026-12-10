import bcrypt from 'bcryptjs';
import { env, isPlaceholderSecret } from '../config/env';
import { UserModel } from '../modules/auth/user.model';
import { connectDatabase, disconnectDatabase } from './connect';

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password123',
  'password123!',
  'admin',
  'admin123',
  'admin123!',
  'admin@123',
  'qwerty123!',
  'letmein123!',
  '123456789012',
]);

export class AdminSeedConflictError extends Error {
  constructor(email: string) {
    super(
      `Refusing to seed admin: email "${email}" already belongs to a non-admin user account. Automatic role promotion is disabled.`,
    );
    this.name = 'AdminSeedConflictError';
    Object.setPrototypeOf(this, AdminSeedConflictError.prototype);
  }
}

export function validateAdminPassword(password: string): void {
  const trimmed = password.trim();
  if (isPlaceholderSecret(trimmed) || COMMON_WEAK_PASSWORDS.has(trimmed.toLowerCase())) {
    throw new Error(
      'ADMIN_PASSWORD cannot use a placeholder or weak default value. Configure a unique strong password.',
    );
  }

  const hasMinLength = password.length >= 12;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);

  if (!hasMinLength || !hasUpper || !hasLower || !hasDigit || !hasSpecial) {
    throw new Error(
      'ADMIN_PASSWORD must be at least 12 characters long and include uppercase, lowercase, number, and special characters.',
    );
  }
}

export async function seedAdminFromEnv(): Promise<{ created: boolean; email: string }> {
  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!name || !email || !password) {
    throw new Error(
      'ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD environment variables are required to seed an admin account.',
    );
  }

  validateAdminPassword(password);

  const existing = await UserModel.findOne({ email });
  if (existing) {
    if (existing.role !== 'admin') {
      throw new AdminSeedConflictError(email);
    }
    return { created: false, email };
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await UserModel.create({
    name,
    email,
    passwordHash,
    role: 'admin',
  });

  return { created: true, email };
}

async function run(): Promise<void> {
  await connectDatabase(env.MONGODB_URI);
  try {
    const result = await seedAdminFromEnv();
    console.info(
      result.created
        ? `Admin account created: ${result.email}`
        : `Admin account already exists (idempotent): ${result.email}`,
    );
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module) {
  run().catch((err) => {
    console.error('Admin seed failed:', err);
    process.exit(1);
  });
}
