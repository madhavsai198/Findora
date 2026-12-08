import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { throwIfSupabaseError } from '@/lib/server/errors';
import { handleRouteError, sendSuccess } from '@/lib/server/http';

export async function GET(req: NextRequest) {
  try {
    const sb = getSupabase();
    let query = sb
      .from('event_locations')
      .select('*')
      .eq('active', true)
      .order('name', { ascending: true });

    if (req.nextUrl.searchParams.get('handoffOnly') === 'true') {
      query = query.eq('is_safe_handoff_desk', true);
    }
    const eventId = req.nextUrl.searchParams.get('eventId');
    if (eventId) {
      query = query.or(`event_id.eq.${eventId},event_id.is.null`);
    }

    const { data, error } = await query;
    throwIfSupabaseError(error, 'listing locations');

    return sendSuccess(
      (data || []).map((row: Record<string, any>) => ({
        _id: row.id,
        campusId: row.campus_id || null,
        name: row.name,
        zoneCode: row.zone_code,
        building: row.building || '',
        instructions: row.instructions || '',
        isSafeHandoffDesk: row.is_safe_handoff_desk,
        active: row.active,
        eventId: row.event_id || null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }))
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
