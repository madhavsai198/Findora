import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { throwIfSupabaseError } from '@/lib/server/errors';
import {
  buildPaginationMeta,
  handleRouteError,
  parsePagination,
  sendSuccess,
} from '@/lib/server/http';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const sb = getSupabase();
    const sp = req.nextUrl.searchParams;
    const { page, limit, skip } = parsePagination(sp);
    const type = (sp.get('type') || 'ALL').toUpperCase();
    const statusFilter = (sp.get('status') || '').toUpperCase();
    const eventFilter = sp.get('eventId') || '';
    const scopeFilter = (sp.get('scope') || '').toLowerCase();

    const applyFilter = (rows: Record<string, any>[]) =>
      rows.filter((r) => {
        if (statusFilter && r.status !== statusFilter) return false;
        if (scopeFilter === 'campus' && r.event_id) return false;
        if (scopeFilter === 'event' && !r.event_id) return false;
        if (eventFilter && r.event_id !== eventFilter) return false;
        return true;
      });

    const serialize = (r: Record<string, any>, reportType: 'LOST' | 'FOUND') => ({
      ...r,
      _id: r.id,
      eventId: r.event_id || null,
      reportType,
      location: { label: r.location_label, zone: r.location_zone || '' },
      createdAt: r.created_at,
    });

    if (type === 'LOST') {
      const { data, error } = await sb
        .from('lost_reports')
        .select('*')
        .order('created_at', { ascending: false });
      throwIfSupabaseError(error, 'listing admin lost reports');
      const filtered = applyFilter(data || []);
      return sendSuccess(
        filtered.slice(skip, skip + limit).map((r) => serialize(r, 'LOST')),
        200,
        buildPaginationMeta(page, limit, filtered.length)
      );
    }

    if (type === 'FOUND') {
      const { data, error } = await sb
        .from('found_reports')
        .select('*')
        .order('created_at', { ascending: false });
      throwIfSupabaseError(error, 'listing admin found reports');
      const filtered = applyFilter(data || []);
      return sendSuccess(
        filtered.slice(skip, skip + limit).map((r) => serialize(r, 'FOUND')),
        200,
        buildPaginationMeta(page, limit, filtered.length)
      );
    }

    const [lostRes, foundRes] = await Promise.all([
      sb.from('lost_reports').select('*').order('created_at', { ascending: false }).limit(100),
      sb.from('found_reports').select('*').order('created_at', { ascending: false }).limit(100),
    ]);
    throwIfSupabaseError(lostRes.error || foundRes.error, 'listing admin combined reports');

    const combined = [
      ...applyFilter(lostRes.data || []).map((r) => serialize(r, 'LOST')),
      ...applyFilter(foundRes.data || []).map((r) => serialize(r, 'FOUND')),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return sendSuccess(
      combined.slice(skip, skip + limit),
      200,
      buildPaginationMeta(page, limit, combined.length)
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
