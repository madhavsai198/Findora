export class AppError extends Error {
  statusCode: number;
  code: string;
  details: unknown;

  constructor(statusCode: number, code: string, message: string, details: unknown = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function throwIfSupabaseError(
  error: { code?: string; message?: string } | null | undefined,
  operation = 'database operation'
): void {
  if (!error) return;

  if (error.code === 'PGRST205' || error.code === '42P01') {
    throw new AppError(
      503,
      'SUPABASE_SCHEMA_MISSING',
      `Database tables are not initialized (${operation}). Run supabase/schema.sql in Supabase SQL Editor.`
    );
  }

  if (error.code === '23505') {
    throw new AppError(409, 'CONFLICT', `Duplicate record conflict during ${operation}.`);
  }

  if (error.code === '22P02' || error.code === '23503') {
    throw new AppError(400, 'INVALID_REFERENCE', `Invalid identifier or reference during ${operation}.`);
  }

  throw new AppError(500, 'DATABASE_ERROR', `Database failure during ${operation}.`);
}
