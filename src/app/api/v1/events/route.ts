import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { throwIfSupabaseError } from '@/lib/server/errors';
import { handleRouteError, sendSuccess } from '@/lib/server/http';

export async function GET(req: NextRequest) {
  try {
    const sb = getSupabase();
    const activeOnly = req.nextUrl.searchParams.get('active') !== 'false';

    let query = sb.from('events').select('*').order('start_time', { ascending: false });
    if (activeOnly) query = query.eq('active', true);

    const { data, error } = await query;
    throwIfSupabaseError(error, 'listing events');

    return sendSuccess(
      (data || []).map((row: Record<string, any>) => ({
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
      }))
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
