import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, handleRouteError, sendSuccess } from '@/lib/server/http';
import { serializeAdminEvent } from '@/lib/server/serializers';

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(req);
    const { id } = await context.params;
    assertValidUuid(id, 'event id');

    const sb = getSupabase();
    const { data: event, error: eventErr } = await sb
      .from('events')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(eventErr, 'finding event for activity report');

    if (!event) throw new AppError(404, 'EVENT_NOT_FOUND', 'Event not found.');

    const [lostRes, foundRes, matchesRes, locationsRes] = await Promise.all([
      sb
        .from('lost_reports')
        .select('*')
        .eq('event_id', event.id)
        .order('created_at', { ascending: false }),
      sb
        .from('found_reports')
        .select('*')
        .eq('event_id', event.id)
        .order('created_at', { ascending: false }),
      sb.from('matches').select('*').order('created_at', { ascending: false }),
      sb
        .from('event_locations')
        .select('*')
        .eq('event_id', event.id)
        .order('name', { ascending: true }),
    ]);
    throwIfSupabaseError(
      lostRes.error || foundRes.error || matchesRes.error || locationsRes.error,
      'fetching event activity'
    );

    const lostRows = lostRes.data || [];
    const foundRows = foundRes.data || [];
    const lostIds = new Set(lostRows.map((r: Record<string, any>) => r.id));
    const foundIds = new Set(foundRows.map((r: Record<string, any>) => r.id));
    const eventMatches = (matchesRes.data || []).filter(
      (m: Record<string, any>) => lostIds.has(m.lost_report_id) || foundIds.has(m.found_report_id)
    );

    return sendSuccess({
      event: serializeAdminEvent(event),
      summary: {
        lostCount: lostRows.length,
        foundCount: foundRows.length,
        matchCount: eventMatches.length,
        verifiedMatchCount: eventMatches.filter((m: Record<string, any>) =>
          ['VERIFIED', 'COMPLETED'].includes(m.status)
        ).length,
        handoffDeskCount: (locationsRes.data || []).length,
      },
      lostReports: lostRows.map((r: Record<string, any>) => ({
        ...r,
        _id: r.id,
        createdAt: r.created_at,
      })),
      foundReports: foundRows.map((r: Record<string, any>) => ({
        ...r,
        _id: r.id,
        createdAt: r.created_at,
      })),
      matches: eventMatches,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
