import { z } from 'zod';
import { AppError } from '../utils/AppError.js';
import { sanitizeObjectKeys } from '../utils/sanitize.js';

const uuidSchema = z.string().uuid();

export function validateBody(schema) {
  return (req, res, next) => {
    const sanitized = sanitizeObjectKeys(req.body || {});
    const result = schema.safeParse(sanitized);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));
      return next(
        new AppError(400, 'VALIDATION_ERROR', details[0]?.message || 'Invalid request body.', details)
      );
    }
    req.body = result.data;
    return next();
  };
}

export function validateObjectIdParam(paramName = 'id') {
  return (req, res, next) => {
    const value = req.params[paramName];
    if (!uuidSchema.safeParse(value).success) {
      return next(new AppError(400, 'INVALID_ID', `Invalid identifier for parameter "${paramName}".`));
    }
    return next();
  };
}
