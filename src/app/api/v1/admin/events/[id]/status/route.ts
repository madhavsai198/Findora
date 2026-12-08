import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { recordAuditLog } from '@/lib/server/audit';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { toggleEventStatusSchema } from '@/lib/server/validators';
import { serializeAdminEvent } from '@/lib/server/serializers';

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAdmin(req);
    const { id } = await context.params;
    assertValidUuid(id, 'event id');

    const body = toggleEventStatusSchema.parse(await req.json());
    const sb = getSupabase();

    const { data: updated, error } = await sb
      .from('events')
      .update({ active: body.active })
      .eq('id', id)
      .select('*')
      .maybeSingle();
    throwIfSupabaseError(error, 'toggling event status');

    if (!updated) throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found.');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: updated.active ? 'ADMIN_EVENT_ACTIVATED' : 'ADMIN_EVENT_DEACTIVATED',
      resourceType: 'Event',
      resourceId: updated.id,
      ipAddress: getClientIp(req),
    });

    return sendSuccess(serializeAdminEvent(updated));
  } catch (err) {
    return handleRouteError(err);
  }
}
