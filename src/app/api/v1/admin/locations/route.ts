import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { resolveActiveCampus } from '@/lib/server/campus';
import { recordAuditLog } from '@/lib/server/audit';
import { throwIfSupabaseError } from '@/lib/server/errors';
import { getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { createLocationSchema } from '@/lib/server/validators';

import { serializeAdminLocation } from '@/lib/server/serializers';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const sb = getSupabase();
    const { data, error } = await sb
      .from('event_locations')
      .select('*')
      .order('created_at', { ascending: false });
    throwIfSupabaseError(error, 'listing admin locations');

    return sendSuccess((data || []).map(serializeAdminLocation));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireAdmin(req);
    const body = createLocationSchema.parse(await req.json());
    const sb = getSupabase();
    const campus = await resolveActiveCampus();

    const { data: location, error } = await sb
      .from('event_locations')
      .insert({
        campus_id: body.campusId || campus.id || null,
        name: body.name,
        zone_code: body.zoneCode,
        building: body.building,
        instructions: body.instructions,
        is_safe_handoff_desk: body.isSafeHandoffDesk,
        active: body.active,
        event_id: body.eventId || null,
      })
      .select('*')
      .single();
    throwIfSupabaseError(error, 'creating location');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'ADMIN_LOCATION_CREATED',
      resourceType: 'EventLocation',
      resourceId: location.id,
      ipAddress: getClientIp(req),
      metadata: {
        zoneCode: location.zone_code,
        isSafeHandoffDesk: location.is_safe_handoff_desk,
      },
    });

    return sendSuccess(serializeAdminLocation(location), 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
