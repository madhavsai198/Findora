import multer from 'multer';
import { logger } from '../config/logger.js';
import { sendError } from '../utils/apiResponse.js';
import { AppError } from '../utils/AppError.js';

export function notFoundHandler(req, res) {
  return sendError(res, 404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found.`);
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Each uploaded image must be 5 MB or smaller.'
        : err.code === 'LIMIT_FILE_COUNT'
          ? 'You can upload at most 5 images per submission.'
          : err.message;
    return sendError(res, 400, 'UPLOAD_ERROR', message);
  }

  logger.error('Unhandled server error', {
    path: req.originalUrl,
    method: req.method,
    error: err?.message || 'Unknown error',
  });

  return sendError(
    res,
    500,
    'INTERNAL_SERVER_ERROR',
    'An unexpected server error occurred. Please try again later.'
  );
}
