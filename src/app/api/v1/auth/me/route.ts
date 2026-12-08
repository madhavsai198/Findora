import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth, toSafeUser } from '@/lib/server/auth';
import { recordAuditLog } from '@/lib/server/audit';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { updateProfileSchema } from '@/lib/server/validators';

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);
    const sb = getSupabase();

    const { data: row, error } = await sb
      .from('users')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();
    throwIfSupabaseError(error, 'loading current user');

    if (!row) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    return sendSuccess(toSafeUser(row));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);
    const body = updateProfileSchema.parse(await req.json());
    const sb = getSupabase();

    const updates: Record<string, string> = {};
    if (body.name !== undefined) updates.name = body.name;
    if (body.campusZone !== undefined) updates.campus_zone = body.campusZone;
    if (body.phoneMasked !== undefined) updates.phone_masked = body.phoneMasked;

    const { data: updated, error } = await sb
      .from('users')
      .update(updates)
      .eq('id', user.id)
      .select('*')
      .single();
    throwIfSupabaseError(error, 'updating profile');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'PROFILE_UPDATED',
      resourceType: 'User',
      resourceId: updated.id,
      ipAddress: getClientIp(req),
    });

    return sendSuccess(toSafeUser(updated));
  } catch (err) {
    return handleRouteError(err);
  }
}
