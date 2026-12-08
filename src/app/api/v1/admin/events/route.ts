import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { resolveActiveCampus } from '@/lib/server/campus';
import { recordAuditLog } from '@/lib/server/audit';
import { throwIfSupabaseError } from '@/lib/server/errors';
import { getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { createEventSchema } from '@/lib/server/validators';

import { serializeAdminEvent } from '@/lib/server/serializers';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const sb = getSupabase();
    const { data, error } = await sb
      .from('events')
      .select('*')
      .order('created_at', { ascending: false });
    throwIfSupabaseError(error, 'listing admin events');

    return sendSuccess((data || []).map(serializeAdminEvent));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireAdmin(req);
    const body = createEventSchema.parse(await req.json());
    const sb = getSupabase();
    const campus = await resolveActiveCampus();

    const { data: event, error } = await sb
      .from('events')
      .insert({
        campus_id: body.campusId || campus.id || null,
        name: body.name,
        code: body.code,
        description: body.description,
        venue: body.venue,
        start_time: body.startTime.toISOString(),
        end_time: body.endTime.toISOString(),
        active: body.active,
      })
      .select('*')
      .single();
    throwIfSupabaseError(error, 'creating event');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'ADMIN_EVENT_CREATED',
      resourceType: 'Event',
      resourceId: event.id,
      ipAddress: getClientIp(req),
      metadata: { code: event.code },
    });

    return sendSuccess(serializeAdminEvent(event), 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
