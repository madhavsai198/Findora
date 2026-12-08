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
    const statusFilter = (sp.get('status') || '').toUpperCase();

    const { data, error } = await sb
      .from('recoveries')
      .select('*')
      .order('created_at', { ascending: false });
    throwIfSupabaseError(error, 'listing admin returns');

    const filtered = (data || []).filter(
      (r: Record<string, any>) => !statusFilter || r.status === statusFilter
    );
    const paged = filtered.slice(skip, skip + limit).map((r: Record<string, any>) => ({
      ...r,
      _id: r.id,
      handoffMethod: r.handoff_method,
      preferredLocation: r.suggested_locations?.[0] || 'Campus Desk',
      scheduledStart: r.scheduled_window?.start || null,
      completedAt: r.completed_at,
      createdAt: r.created_at,
    }));

    return sendSuccess(paged, 200, buildPaginationMeta(page, limit, filtered.length));
  } catch (err) {
    return handleRouteError(err);
  }
}
