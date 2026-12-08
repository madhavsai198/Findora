import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, handleRouteError, sendSuccess } from '@/lib/server/http';

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    assertValidUuid(id, 'event id');
    const sb = getSupabase();
    const { data: event, error } = await sb.from('events').select('*').eq('id', id).maybeSingle();
    throwIfSupabaseError(error, 'fetching event');

    if (!event) {
      throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found.');
    }

    return sendSuccess({
      _id: event.id,
      campusId: event.campus_id || null,
      name: event.name,
      code: event.code,
      description: event.description || '',
      venue: event.venue,
      startTime: event.start_time,
      endTime: event.end_time,
      active: event.active,
      createdAt: event.created_at,
      updatedAt: event.updated_at,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
