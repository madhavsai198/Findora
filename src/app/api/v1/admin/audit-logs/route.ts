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

    const { data: logs, count, error } = await sb
      .from('audit_logs')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(skip, skip + limit - 1);
    throwIfSupabaseError(error, 'fetching audit logs');

    return sendSuccess(
      (logs || []).map((l: Record<string, any>) => ({
        _id: l.id,
        actorId: l.actor_id,
        actorRole: l.actor_role,
        action: l.action,
        resourceType: l.resource_type,
        resourceId: l.resource_id,
        outcome: l.outcome,
        createdAt: l.created_at,
      })),
      200,
      buildPaginationMeta(page, limit, count ?? 0)
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
