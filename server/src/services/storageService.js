import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from '../config/env.js';
import { getCloudinaryClient, isCloudinaryConfigured } from '../config/cloudinary.js';
import { AppError } from '../utils/AppError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const LOCAL_UPLOAD_ROOT = path.resolve(__dirname, '../../storage/uploads');

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function uploadBufferToCloudinary(buffer, folder, publicId) {
  const cloudinary = getCloudinaryClient();
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        public_id: publicId,
        resource_type: 'image',
        flags: 'strip_profile',
        overwrite: false,
      },
      (error, result) => {
        if (error || !result) {
          return reject(error || new Error('Cloudinary upload returned empty result.'));
        }
        return resolve(result);
      }
    );
    stream.end(buffer);
  });
}

/**
 * Uploads validated image buffers using UUID-generated storage identifiers
 * (never trusting user-supplied filenames).
 */
export async function storeUploadedImages(files = [], { folder, visibility = 'PUBLIC_THUMB' }) {
  if (!files || files.length === 0) return [];

  const useCloudinary = isCloudinaryConfigured();
  if (!useCloudinary && !env.ALLOW_LOCAL_UPLOAD_FALLBACK) {
    throw new AppError(
      503,
      'STORAGE_NOT_CONFIGURED',
      'Image storage provider is not configured.'
    );
  }

  const assets = [];

  for (const file of files) {
    const ext = MIME_TO_EXT[file.mimetype];
    if (!ext) {
      throw new AppError(400, 'INVALID_FILE_TYPE', 'Unsupported image format.');
    }

    const randomKey = crypto.randomUUID();
    const publicId = `findora_${folder}_${randomKey}`;

    if (useCloudinary) {
      try {
        const result = await uploadBufferToCloudinary(file.buffer, `findora/${folder}`, randomKey);
        assets.push({
          url: result.secure_url,
          publicId: result.public_id,
          storageProvider: 'cloudinary',
          format: result.format || ext,
          bytes: result.bytes || file.size,
          width: result.width || 0,
          height: result.height || 0,
          visibility,
          piiRedacted: false,
          uploadedAt: new Date(),
        });
      } catch (err) {
        throw new AppError(502, 'IMAGE_UPLOAD_FAILED', 'Cloud image storage upload failed.');
      }
    } else {
      await fs.mkdir(LOCAL_UPLOAD_ROOT, { recursive: true });
      const safeFileName = `${publicId}.${ext}`;
      const targetPath = path.join(LOCAL_UPLOAD_ROOT, safeFileName);
      await fs.writeFile(targetPath, file.buffer);

      assets.push({
        url: `/api/v1/media/${safeFileName}`,
        publicId: safeFileName,
        storageProvider: 'local',
        format: ext,
        bytes: file.size,
        width: 0,
        height: 0,
        visibility,
        piiRedacted: false,
        uploadedAt: new Date(),
      });
    }
  }

  return assets;
}

export async function deleteStoredImages(images = []) {
  if (!images || images.length === 0) return;

  for (const img of images) {
    if (!img?.publicId) continue;
    try {
      if (img.storageProvider === 'cloudinary' && isCloudinaryConfigured()) {
        await getCloudinaryClient().uploader.destroy(img.publicId);
      } else if (img.storageProvider === 'local') {
        const safeName = path.basename(img.publicId);
        await fs.rm(path.join(LOCAL_UPLOAD_ROOT, safeName), { force: true });
      }
    } catch {
      // Cleanup failure should not crash resource deletion
    }
  }
}
