import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';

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
    .default('dev-only-jwt-secret-change-in-production-32chars'),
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
  if (
    parsed.data.NODE_ENV === 'production' &&
    (!source.JWT_SECRET || source.JWT_SECRET.length < 32)
  ) {
    throw new Error('JWT_SECRET must be explicitly set to at least 32 characters in production');
  }
  return parsed.data;
}

export const env = loadEnv();
