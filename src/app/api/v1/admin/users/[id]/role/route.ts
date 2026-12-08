import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAdmin, toSafeUser } from '@/lib/server/auth';
import { recordAuditLog } from '@/lib/server/audit';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { updateUserRoleSchema } from '@/lib/server/validators';

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAdmin(req);
    const { id } = await context.params;
    assertValidUuid(id, 'user id');

    const body = updateUserRoleSchema.parse(await req.json());
    if (!body.role && !body.status) {
      throw new AppError(400, 'EMPTY_UPDATE', 'Provide role or status to update.');
    }

    if (id === user.id && (body.role === 'USER' || body.status === 'SUSPENDED')) {
      throw new AppError(
        400,
        'SELF_DEMOTION_BLOCKED',
        'Admins cannot demote or suspend their own account.'
      );
    }

    const sb = getSupabase();
    const { data: target, error: findErr } = await sb
      .from('users')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding user for role update');

    if (!target) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');

    const patch: Record<string, string> = {};
    if (body.role) patch.role = body.role;
    if (body.status) patch.status = body.status;

    const { data: updated, error: updErr } = await sb
      .from('users')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating user role or status');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'ADMIN_USER_UPDATED',
      resourceType: 'User',
      resourceId: updated.id,
      ipAddress: getClientIp(req),
      metadata: patch,
    });

    return sendSuccess(toSafeUser(updated));
  } catch (err) {
    return handleRouteError(err);
  }
}
