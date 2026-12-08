import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  CAMPUS_CODE: z.string().trim().min(1).default('NIAT'),
  CAMPUS_NAME: z.string().trim().min(1).default('NIAT'),
  CAMPUS_FULL_NAME: z
    .string()
    .trim()
    .min(1)
    .default('NIAT – Institute of Advanced Technologies'),
  SUPABASE_URL: z.string().url('SUPABASE_URL must be a valid URL'),
  SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10, 'SUPABASE_SERVICE_ROLE_KEY is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  INTERNAL_API_SECRET: z.string().min(8).default('findora_internal_secret_dev'),
  AI_SERVICE_URL: z.string().default('http://localhost:8000/api/v1'),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  ALLOW_LOCAL_UPLOAD_FALLBACK: z
    .enum(['true', 'false'])
    .optional()
    .default('true')
    .transform((v) => v === 'true'),
});

export function loadEnv(overrides = {}) {
  const merged = {
    ...process.env,
    ...(process.env.NODE_ENV === 'test'
      ? {
          SUPABASE_URL: process.env.SUPABASE_URL || 'https://test-project.supabase.co',
          SUPABASE_SERVICE_ROLE_KEY:
            process.env.SUPABASE_SERVICE_ROLE_KEY || 'sb_secret_test_key_placeholder',
          JWT_SECRET: process.env.JWT_SECRET || 'test_jwt_secret_at_least_16_chars_long',
        }
      : {}),
    ...overrides,
  };

  const parsed = envSchema.safeParse(merged);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return parsed.data;
}

export const env = loadEnv();
