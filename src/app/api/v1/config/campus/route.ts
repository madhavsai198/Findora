import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { resolveActiveCampus } from '@/lib/server/campus';
import { throwIfSupabaseError } from '@/lib/server/errors';
import { handleRouteError, sendSuccess } from '@/lib/server/http';

export async function GET(req: NextRequest) {
  try {
    const sb = getSupabase();
    const campusCode = req.nextUrl.searchParams.get('campus') || undefined;
    const campus = await resolveActiveCampus(campusCode);

    let eventsQuery = sb
      .from('events')
      .select('*')
      .eq('active', true)
      .order('start_time', { ascending: true });
    let locQuery = sb
      .from('event_locations')
      .select('*')
      .eq('active', true)
      .eq('is_safe_handoff_desk', true)
      .order('name', { ascending: true });

    if (campus.id) {
      eventsQuery = eventsQuery.or(`campus_id.eq.${campus.id},campus_id.is.null`);
      locQuery = locQuery.or(`campus_id.eq.${campus.id},campus_id.is.null`);
    }

    const [{ data: events, error: evErr }, { data: handoffLocations, error: locErr }] =
      await Promise.all([eventsQuery, locQuery]);

    if (evErr?.code === 'PGRST205' || locErr?.code === 'PGRST205') {
      return sendSuccess({
        campus,
        activeEvents: [],
        safeHandoffLocations: [],
        schemaReady: false,
      });
    }

    throwIfSupabaseError(evErr || locErr, 'loading campus config');

    return sendSuccess({
      campus,
      activeEvents: (events || []).map((row: Record<string, any>) => ({
        _id: row.id,
        campusId: row.campus_id || null,
        name: row.name,
        code: row.code,
        description: row.description || '',
        venue: row.venue,
        startTime: row.start_time,
        endTime: row.end_time,
        active: row.active,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
      safeHandoffLocations: (handoffLocations || []).map((l: Record<string, any>) => ({
        _id: l.id,
        name: l.name,
        zoneCode: l.zone_code,
        building: l.building || '',
        instructions: l.instructions || '',
        eventId: l.event_id || null,
      })),
      schemaReady: true,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
