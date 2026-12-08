import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAdmin, toSafeUser } from '@/lib/server/auth';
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
    const q = (sp.get('q') || '').trim().toLowerCase();
    const roleFilter = (sp.get('role') || '').toUpperCase();

    const { data, error } = await sb
      .from('users')
      .select('*')
      .order('created_at', { ascending: false });
    throwIfSupabaseError(error, 'listing admin users');

    const filtered = (data || []).filter((u: Record<string, any>) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (q) {
        const hay = `${u.name || ''} ${u.email || ''} ${u.campus_zone || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const paged = filtered.slice(skip, skip + limit).map((u: Record<string, any>) => toSafeUser(u));
    return sendSuccess(paged, 200, buildPaginationMeta(page, limit, filtered.length));
  } catch (err) {
    return handleRouteError(err);
  }
}
