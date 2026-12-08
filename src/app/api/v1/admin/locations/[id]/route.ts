import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { recordAuditLog } from '@/lib/server/audit';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { updateLocationSchema } from '@/lib/server/validators';
import { serializeAdminLocation } from '@/lib/server/serializers';

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAdmin(req);
    const { id } = await context.params;
    assertValidUuid(id, 'location id');

    const body = updateLocationSchema.parse(await req.json());
    const sb = getSupabase();

    const { data: existing, error: findErr } = await sb
      .from('event_locations')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding location');

    if (!existing) throw new AppError(404, 'LOCATION_NOT_FOUND', 'Location not found.');

    const updates: Record<string, unknown> = {};
    if (body.name !== undefined) updates.name = body.name;
    if (body.zoneCode !== undefined) updates.zone_code = body.zoneCode;
    if (body.building !== undefined) updates.building = body.building;
    if (body.instructions !== undefined) updates.instructions = body.instructions;
    if (body.isSafeHandoffDesk !== undefined) updates.is_safe_handoff_desk = body.isSafeHandoffDesk;
    if (body.active !== undefined) updates.active = body.active;
    if (body.eventId !== undefined) updates.event_id = body.eventId || null;

    const { data: updated, error: updErr } = await sb
      .from('event_locations')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating location');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'ADMIN_LOCATION_UPDATED',
      resourceType: 'EventLocation',
      resourceId: updated.id,
      ipAddress: getClientIp(req),
    });

    return sendSuccess(serializeAdminLocation(updated));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAdmin(req);
    const { id } = await context.params;
    assertValidUuid(id, 'location id');

    const sb = getSupabase();
    const { data: deleted, error } = await sb
      .from('event_locations')
      .delete()
      .eq('id', id)
      .select('id')
      .maybeSingle();
    throwIfSupabaseError(error, 'deleting location');

    if (!deleted) throw new AppError(404, 'LOCATION_NOT_FOUND', 'Location not found.');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'ADMIN_LOCATION_DELETED',
      resourceType: 'EventLocation',
      resourceId: id,
      ipAddress: getClientIp(req),
    });

    return sendSuccess({ deleted: true, id });
  } catch (err) {
    return handleRouteError(err);
  }
}
