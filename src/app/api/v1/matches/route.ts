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

import { serializeMatch } from '@/lib/server/serializers';

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.nextUrl.searchParams);

    const { data: matches, count, error } = await sb
      .from('matches')
      .select('*', { count: 'exact' })
      .or(`lost_user_id.eq.${user.id},found_user_id.eq.${user.id}`)
      .order('created_at', { ascending: false })
      .range(skip, skip + limit - 1);
    throwIfSupabaseError(error, 'listing matches');

    const serialized = await Promise.all((matches || []).map(serializeMatch));
    return sendSuccess(serialized, 200, buildPaginationMeta(page, limit, count ?? 0));
  } catch (err) {
    return handleRouteError(err);
  }
}
