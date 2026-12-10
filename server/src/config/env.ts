import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';

export const DEV_ONLY_JWT_SECRET = 'dev-only-jwt-secret-change-in-production-32chars';

const PLACEHOLDER_SECRET_PATTERNS: RegExp[] = [
  /replace[-_\s]?with/i,
  /replace[-_\s]?me/i,
  /change[-_\s]?me/i,
  /change[-_\s]?in[-_\s]?prod/i,
  /dev[-_\s]?only/i,
  /placeholder/i,
  /your[-_\s]?(jwt|secret|password|admin)/i,
  /(example|sample|default|dummy)[-_]?(jwt|secret|key|password)/i,
];

/**
 * Returns true if a secret or credential value is blank, matches the known
 * development-only JWT fallback, or contains recognizable placeholder tokens.
 */
export function isPlaceholderSecret(value: string): boolean {
  const normalized = value.trim();
  if (!normalized) {
    return true;
  }
  if (normalized === DEV_ONLY_JWT_SECRET) {
    return true;
  }
  return PLACEHOLDER_SECRET_PATTERNS.some((pattern) => pattern.test(normalized));
}

/**
 * Resolves the monorepo root `.env` path relative to this module's location
 * (`server/src/config` in dev/test or `server/dist/config` in compiled production),
 * so root `.env` is loaded reliably regardless of `process.cwd()`.
 */
export function resolveRootEnvPath(fromDir: string = __dirname): string {
  return path.resolve(fromDir, '../../../.env');
}

export function loadEnvFiles(fromDir: string = __dirname): string[] {
  const loaded: string[] = [];
  const candidates = [resolveRootEnvPath(fromDir), path.resolve(fromDir, '../../.env')];

  for (const envPath of candidates) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath, override: false });
      loaded.push(envPath);
    }
  }
  return loaded;
}

loadEnvFiles();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/evently?replicaSet=rs0'),
  JWT_SECRET: z
    .string()
    .min(16, 'JWT_SECRET must be at least 16 characters')
    .default(DEV_ONLY_JWT_SECRET),
  JWT_EXPIRES_IN: z.string().min(1).default('7d'),
  CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
  ADMIN_NAME: z.string().optional(),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().optional(),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): EnvConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  if (parsed.data.NODE_ENV === 'production') {
    const rawSecret = source.JWT_SECRET?.trim() ?? '';
    if (rawSecret.length < 32) {
      throw new Error('JWT_SECRET must be explicitly set to at least 32 characters in production');
    }
    if (isPlaceholderSecret(rawSecret)) {
      throw new Error(
        'JWT_SECRET cannot use a placeholder or development-only value in production',
      );
    }
  }
  return parsed.data;
}

export const env = loadEnv();
