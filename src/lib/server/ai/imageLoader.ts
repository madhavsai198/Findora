import { hasValidImageMagicBytes } from '../storage';
import type { LoadedImage } from './types';

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGES = 3;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_FETCH_TIMEOUT_MS = 5000;

function isSafeExternalImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function loadSupportedImages(options: {
  imageUrls?: string[];
  imageBase64?: string | null;
}): Promise<LoadedImage[]> {
  const loaded: LoadedImage[] = [];

  if (options.imageBase64) {
    try {
      let b64 = options.imageBase64.trim();
      let mime = 'image/jpeg';
      const dataUrlMatch = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i.exec(b64);
      if (dataUrlMatch) {
        mime = dataUrlMatch[1].toLowerCase();
        b64 = dataUrlMatch[2];
      }
      const buf = Buffer.from(b64, 'base64');
      if (buf.length >= 64 && buf.length <= MAX_IMAGE_BYTES && hasValidImageMagicBytes(buf, mime)) {
        loaded.push({ bytes: buf, mimeType: mime });
      }
    } catch {
      // Ignore malformed base64
    }
  }

  const urls = (options.imageUrls || []).slice(0, MAX_IMAGES);
  for (const url of urls) {
    if (loaded.length >= MAX_IMAGES) break;
    if (!isSafeExternalImageUrl(url)) continue;

    try {
      const resp = await fetch(url, {
        signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS),
      });
      if (!resp.ok) continue;

      const rawMime = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      const buf = Buffer.from(await resp.arrayBuffer());
      // Skip tiny 1x1 tracking pixels or oversized images that Vision rejects
      if (buf.length < 32 || buf.length > MAX_IMAGE_BYTES) continue;

      const mime = ALLOWED_IMAGE_MIME.has(rawMime)
        ? rawMime
        : url.toLowerCase().endsWith('.png')
          ? 'image/png'
          : url.toLowerCase().endsWith('.webp')
            ? 'image/webp'
            : 'image/jpeg';

      if (hasValidImageMagicBytes(buf, mime)) {
        loaded.push({ bytes: buf, mimeType: mime, sourceUrl: url });
      }
    } catch {
      // Skip unreachable images gracefully
    }
  }

  return loaded;
}
