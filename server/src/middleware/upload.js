import multer from 'multer';
import { AppError } from '../utils/AppError.js';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_FILES_COUNT = 5;

const storage = multer.memoryStorage();

function fileFilter(req, file, cb) {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return cb(
      new AppError(
        400,
        'INVALID_FILE_TYPE',
        'Only JPG, PNG, and WebP image files are permitted.'
      )
    );
  }
  return cb(null, true);
}

export const uploadImagesMiddleware = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_FILES_COUNT,
  },
  fileFilter,
}).array('images', MAX_FILES_COUNT);

export function hasValidImageMagicBytes(buffer, mimetype) {
  if (!buffer || buffer.length < 12) return false;

  if (mimetype === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimetype === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimetype === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export function validateUploadedImageBuffers(req, res, next) {
  const files = req.files || [];
  for (const file of files) {
    if (!hasValidImageMagicBytes(file.buffer, file.mimetype)) {
      return next(
        new AppError(
          400,
          'INVALID_IMAGE_CONTENT',
          'Uploaded file content does not match a valid JPG, PNG, or WebP image.'
        )
      );
    }
  }
  return next();
}
