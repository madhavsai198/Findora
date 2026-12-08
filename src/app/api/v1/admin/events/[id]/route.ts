import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { recordAuditLog } from '@/lib/server/audit';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { updateEventSchema } from '@/lib/server/validators';
import { serializeAdminEvent } from '@/lib/server/serializers';

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAdmin(req);
    const { id } = await context.params;
    assertValidUuid(id, 'event id');

    const body = updateEventSchema.parse(await req.json());
    const sb = getSupabase();

    const { data: existing, error: findErr } = await sb
      .from('events')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding event');

    if (!existing) throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found.');

    const updates: Record<string, unknown> = {};
    if (body.name !== undefined) updates.name = body.name;
    if (body.code !== undefined) updates.code = body.code;
    if (body.description !== undefined) updates.description = body.description;
    if (body.venue !== undefined) updates.venue = body.venue;
    if (body.startTime !== undefined) updates.start_time = body.startTime.toISOString();
    if (body.endTime !== undefined) updates.end_time = body.endTime.toISOString();
    if (body.active !== undefined) updates.active = body.active;

    const nextStart = new Date(String(updates.start_time || existing.start_time));
    const nextEnd = new Date(String(updates.end_time || existing.end_time));
    if (nextEnd < nextStart) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Event end time must be on or after start time.');
    }

    const { data: updated, error: updErr } = await sb
      .from('events')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating event');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'ADMIN_EVENT_UPDATED',
      resourceType: 'Event',
      resourceId: updated.id,
      ipAddress: getClientIp(req),
    });

    return sendSuccess(serializeAdminEvent(updated));
  } catch (err) {
    return handleRouteError(err);
  }
}
