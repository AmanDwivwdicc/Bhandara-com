import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
/** Absolute path of the backend/ folder (works from src/config and dist/config). */
export const BACKEND_ROOT = path.resolve(currentDir, '../..');

// Load backend/.env when present. Existing process.env values always win,
// which lets tests and hosting platforms override configuration.
dotenv.config({ path: path.join(BACKEND_ROOT, '.env'), quiet: true });

const emptyToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v);

const optionalText = z.preprocess(emptyToUndefined, z.string().optional());

const envInt = (min: number, max: number, fallback: number) =>
  z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(min).max(max).default(fallback),
  );

const envNumber = (min: number, max: number, fallback: number) =>
  z.preprocess(emptyToUndefined, z.coerce.number().min(min).max(max).default(fallback));

const envSchema = z.object({
  NODE_ENV: z.preprocess(emptyToUndefined, z.enum(['development', 'test', 'production']).default('development')),
  PORT: envInt(1, 65535, 5000),
  MONGODB_URI: z.string({ error: 'MONGODB_URI is required' }).min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string({ error: 'JWT_SECRET is required' }).min(16, 'JWT_SECRET must be at least 16 characters long'),
  JWT_EXPIRES_IN: z.preprocess(emptyToUndefined, z.string().default('7d')),
  // CLIENT_URL may be a single origin or a comma-separated list of origins.
  CLIENT_URL: z.preprocess(emptyToUndefined, z.string().default('http://localhost:5173')),
  SERVER_URL: optionalText,
  CLOUDINARY_CLOUD_NAME: optionalText,
  CLOUDINARY_API_KEY: optionalText,
  CLOUDINARY_API_SECRET: optionalText,
  UPLOAD_DIR: optionalText,
  COOKIE_SAME_SITE: z.preprocess(emptyToUndefined, z.enum(['lax', 'strict', 'none']).optional()),
  BCRYPT_ROUNDS: envInt(4, 15, 10),
  AUTH_RATE_LIMIT_MAX: envInt(1, 100000, 30),
  GENERAL_RATE_LIMIT_MAX: envInt(1, 100000, 600),
  REPORT_RATE_LIMIT_MAX: envInt(1, 100000, 10),
  EVENT_CREATE_RATE_LIMIT_MAX: envInt(1, 100000, 20),
  RATE_LIMIT_WINDOW_MINUTES: envInt(1, 1440, 15),
  MAX_EVIDENCE_PHOTO_MB: envNumber(0.1, 25, 5),
  MAX_INVITATION_MB: envNumber(0.1, 25, 8),
  TRUST_PROXY: envInt(0, 10, 0),
  // Web Push (VAPID). Optional: when any value is missing, nearby alerts are
  // disabled and the app keeps working normally (the API reports enabled: false).
  VAPID_PUBLIC_KEY: optionalText,
  VAPID_PRIVATE_KEY: optionalText,
  VAPID_SUBJECT: optionalText,
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('\n');
  console.error(`Invalid backend environment configuration:\n${problems}\n\nCopy backend/.env.example to backend/.env and fill in the values.`);
  throw new Error('Invalid backend environment configuration');
}

const raw = parsed.data;

const clientOrigins = raw.CLIENT_URL.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

for (const origin of clientOrigins) {
  try {
    new URL(origin);
  } catch {
    throw new Error(`CLIENT_URL contains an invalid origin: "${origin}"`);
  }
}

const cloudinary = {
  cloudName: raw.CLOUDINARY_CLOUD_NAME,
  apiKey: raw.CLOUDINARY_API_KEY,
  apiSecret: raw.CLOUDINARY_API_SECRET,
};

const cloudinaryConfigured = Boolean(cloudinary.cloudName && cloudinary.apiKey && cloudinary.apiSecret);

if (raw.NODE_ENV === 'production') {
  if (!cloudinaryConfigured) {
    throw new Error('Cloudinary credentials (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are required in production.');
  }
  if (raw.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters long in production.');
  }
}

export const env = {
  ...raw,
  clientOrigins,
  cloudinary,
  cloudinaryConfigured,
  isProduction: raw.NODE_ENV === 'production',
  isTest: raw.NODE_ENV === 'test',
  uploadDir: raw.UPLOAD_DIR ? path.resolve(BACKEND_ROOT, raw.UPLOAD_DIR) : path.join(BACKEND_ROOT, 'uploads'),
  serverUrl: (raw.SERVER_URL ?? `http://localhost:${raw.PORT}`).replace(/\/$/, ''),
};

export type Env = typeof env;
