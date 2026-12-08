import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { fetchEventMapByIds } from '@/lib/server/campus';
import { applyReportFilters } from '@/lib/server/filters';
import { throwIfSupabaseError } from '@/lib/server/errors';
import {
  buildPaginationMeta,
  handleRouteError,
  parsePagination,
  sendSuccess,
} from '@/lib/server/http';
import { serializeLostReport } from '@/lib/server/serializers';

export async function GET(req: NextRequest) {
  try {
    await requireAuth(req);
    const sb = getSupabase();
    const sp = req.nextUrl.searchParams;
    const { page, limit, skip } = parsePagination(sp);

    let query = sb
      .from('lost_reports')
      .select('*')
      .in('status', ['OPEN', 'MATCH_FOUND', 'VERIFYING'])
      .order('created_at', { ascending: false });

    if (sp.get('category')) query = query.eq('category', sp.get('category')!);
    if (sp.get('scope') === 'CAMPUS_WIDE') query = query.is('event_id', null);
    if (sp.get('eventId')) query = query.eq('event_id', sp.get('eventId')!);

    const { data, error } = await query;
    throwIfSupabaseError(error, 'browsing lost reports');

    let rows = data || [];
    if (sp.get('scope') === 'EVENT') {
      rows = rows.filter((r: Record<string, any>) => Boolean(r.event_id));
    }
    rows = applyReportFilters(rows, sp, 'lost_at_start');

    const paged = rows.slice(skip, skip + limit);
    const eventMap = await fetchEventMapByIds(paged.map((i: Record<string, any>) => i.event_id));

    return sendSuccess(
      paged.map((r: Record<string, any>) =>
        serializeLostReport(r, eventMap, { includePrivateMeta: false })
      ),
      200,
      buildPaginationMeta(page, limit, rows.length)
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
