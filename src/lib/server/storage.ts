import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import { getServerEnv } from './env';
import { AppError } from './errors';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_FILES_COUNT = 5;

let cloudinaryConfiguredFlag = false;

export function isCloudinaryConfigured(): boolean {
  const env = getServerEnv();
  return Boolean(
    env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
  );
}

function getCloudinaryClient() {
  const env = getServerEnv();
  if (!cloudinaryConfiguredFlag && isCloudinaryConfigured()) {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true,
    });
    cloudinaryConfiguredFlag = true;
  }
  return cloudinary;
}

export function hasValidImageMagicBytes(buffer: Buffer, mimetype: string): boolean {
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

export interface ValidatedFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

export interface StoredImageAsset {
  url: string;
  publicId: string;
  storageProvider: 'cloudinary' | 'local';
  format: string;
  bytes: number;
  width: number;
  height: number;
  visibility: 'PUBLIC_THUMB' | 'VERIFIED_ONLY' | 'PRIVATE_VAULT';
  piiRedacted: boolean;
  uploadedAt: string;
}

export async function extractValidatedFilesFromFormData(formData: FormData): Promise<ValidatedFile[]> {
  const rawEntries = formData.getAll('images');
  const files: File[] = rawEntries.filter(
    (entry): entry is File => typeof entry === 'object' && entry !== null && 'arrayBuffer' in entry && entry.size > 0
  );

  if (files.length > MAX_FILES_COUNT) {
    throw new AppError(400, 'TOO_MANY_FILES', `Maximum ${MAX_FILES_COUNT} images allowed.`);
  }

  const validated: ValidatedFile[] = [];
  for (const file of files) {
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      throw new AppError(
        400,
        'INVALID_FILE_TYPE',
        'Only JPG, PNG, and WebP image files are permitted.'
      );
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new AppError(400, 'FILE_TOO_LARGE', 'Each image must be 5 MB or smaller.');
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!hasValidImageMagicBytes(buffer, file.type)) {
      throw new AppError(
        400,
        'INVALID_IMAGE_CONTENT',
        'Uploaded file content does not match a valid JPG, PNG, or WebP image.'
      );
    }

    validated.push({ buffer, mimetype: file.type, size: file.size });
  }

  return validated;
}

function uploadBufferToCloudinary(
  buffer: Buffer,
  folder: string,
  publicId: string
): Promise<{
  secure_url: string;
  public_id: string;
  format?: string;
  bytes?: number;
  width?: number;
  height?: number;
}> {
  const client = getCloudinaryClient();
  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(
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

export const LOCAL_UPLOAD_ROOT = path.resolve(process.cwd(), 'storage/uploads');

export async function storeUploadedImages(
  files: ValidatedFile[],
  options: { folder: string; visibility?: 'PUBLIC_THUMB' | 'VERIFIED_ONLY' | 'PRIVATE_VAULT' }
): Promise<StoredImageAsset[]> {
  if (!files || files.length === 0) return [];

  const env = getServerEnv();
  const useCloudinary = isCloudinaryConfigured();
  if (!useCloudinary && !env.ALLOW_LOCAL_UPLOAD_FALLBACK) {
    throw new AppError(
      503,
      'STORAGE_NOT_CONFIGURED',
      'Image storage provider is not configured.'
    );
  }

  const visibility = options.visibility || 'PUBLIC_THUMB';
  const assets: StoredImageAsset[] = [];

  for (const file of files) {
    const ext = MIME_TO_EXT[file.mimetype];
    if (!ext) {
      throw new AppError(400, 'INVALID_FILE_TYPE', 'Unsupported image format.');
    }

    const randomKey = crypto.randomUUID();
    const publicId = `findora_${options.folder}_${randomKey}`;

    if (useCloudinary) {
      try {
        const result = await uploadBufferToCloudinary(
          file.buffer,
          `findora/${options.folder}`,
          randomKey
        );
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
          uploadedAt: new Date().toISOString(),
        });
      } catch {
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
        uploadedAt: new Date().toISOString(),
      });
    }
  }

  return assets;
}

export async function deleteStoredImages(images: Array<{ publicId?: string; storageProvider?: string }> = []): Promise<void> {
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
      // Cleanup failure should not block record deletion
    }
  }
}
