import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { throwIfSupabaseError } from '@/lib/server/errors';
import {
  buildPaginationMeta,
  handleRouteError,
  parsePagination,
  sendSuccess,
} from '@/lib/server/http';

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.nextUrl.searchParams);

    const { data: items, count, error } = await sb
      .from('notifications')
      .select('*', { count: 'exact' })
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .range(skip, skip + limit - 1);
    throwIfSupabaseError(error, 'listing notifications');

    return sendSuccess(
      (items || []).map((row: Record<string, any>) => ({
        _id: row.id,
        type: row.type,
        title: row.title,
        message: row.message,
        read: row.read,
        linkTo: row.link_to || '',
        createdAt: row.created_at,
      })),
      200,
      buildPaginationMeta(page, limit, count ?? 0)
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
