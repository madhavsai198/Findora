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
    const { page, limit, skip } = parsePagination(req.nextUrl.searchParams);

    const { data, count, error } = await sb
      .from('matches')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(skip, skip + limit - 1);
    throwIfSupabaseError(error, 'listing admin matches');

    return sendSuccess(
      (data || []).map((m: Record<string, any>) => ({ ...m, _id: m.id })),
      200,
      buildPaginationMeta(page, limit, count ?? 0)
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
