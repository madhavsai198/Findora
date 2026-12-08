import { AppError } from './AppError.js';
import { logger } from '../config/logger.js';

export function throwIfSupabaseError(error, context = 'database operation') {
  if (!error) return;

  if (error.code === '23505') {
    throw new AppError(409, 'DUPLICATE_RESOURCE', 'A record with this unique value already exists.');
  }
  if (error.code === '22P02') {
    throw new AppError(400, 'INVALID_ID', 'Invalid identifier format.');
  }
  if (error.code === '23503') {
    throw new AppError(400, 'INVALID_REFERENCE', 'Referenced record does not exist.');
  }
  if (error.code === 'PGRST205') {
    logger.error(`Supabase table missing during ${context}`, {
      code: error.code,
      message: error.message,
    });
    throw new AppError(
      503,
      'DATABASE_SCHEMA_NOT_READY',
      'Database schema is not initialized yet. Run server/supabase/schema.sql in Supabase SQL Editor.'
    );
  }

  logger.error(`Supabase error during ${context}`, {
    code: error.code,
    message: error.message,
  });
  throw new AppError(500, 'DATABASE_ERROR', 'A database operation failed. Please try again later.');
}
