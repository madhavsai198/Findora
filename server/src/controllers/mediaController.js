import fs from 'fs/promises';
import path from 'path';
import { getSupabase } from '../config/db.js';
import { LOCAL_UPLOAD_ROOT } from '../services/storageService.js';
import { AppError } from '../utils/AppError.js';
import { throwIfSupabaseError } from '../utils/supabaseErrors.js';

export async function serveProtectedMedia(req, res, next) {
  try {
    const rawId = req.params.fileId || '';
    const safeName = path.basename(rawId);
    if (
      !safeName ||
      safeName !== rawId ||
      !/^findora_[a-z-]+_[a-f0-9-]+\.(jpg|png|webp)$/i.test(safeName)
    ) {
      return next(new AppError(400, 'INVALID_MEDIA_ID', 'Invalid media identifier.'));
    }

    const sb = getSupabase();
    const filterJson = JSON.stringify([{ publicId: safeName }]);

    const [{ data: belonging, error: bErr }, { data: found, error: fErr }, { data: lost, error: lErr }] =
      await Promise.all([
        sb.from('belongings').select('owner_id').contains('images', filterJson).maybeSingle(),
        sb.from('found_reports').select('reporter_id, images').contains('images', filterJson).maybeSingle(),
        sb.from('lost_reports').select('reporter_id').contains('images', filterJson).maybeSingle(),
      ]);

    throwIfSupabaseError(bErr || fErr || lErr, 'checking media permissions');

    if (belonging) {
      if (belonging.owner_id !== req.user.id && req.user.role !== 'ADMIN') {
        return next(new AppError(403, 'FORBIDDEN', 'You do not have permission to view this private image.'));
      }
    } else if (found) {
      const asset = (found.images || []).find((i) => i.publicId === safeName);
      if (
        asset?.visibility === 'VERIFIED_ONLY' &&
        found.reporter_id !== req.user.id &&
        req.user.role !== 'ADMIN'
      ) {
        return next(new AppError(403, 'FORBIDDEN', 'Image restricted until ownership verification completes.'));
      }
    } else if (lost && lost.reporter_id !== req.user.id && req.user.role !== 'ADMIN') {
      return next(new AppError(403, 'FORBIDDEN', 'You do not have permission to view this report image.'));
    }

    const filePath = path.join(LOCAL_UPLOAD_ROOT, safeName);
    try {
      await fs.access(filePath);
    } catch {
      return next(new AppError(404, 'MEDIA_NOT_FOUND', 'Media file not found.'));
    }

    return res.sendFile(filePath);
  } catch (err) {
    return next(err);
  }
}
