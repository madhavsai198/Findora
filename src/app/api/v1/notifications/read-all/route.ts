import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { throwIfSupabaseError } from '@/lib/server/errors';
import { handleRouteError, sendSuccess } from '@/lib/server/http';

export async function PATCH(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);
    const sb = getSupabase();
    const { data, error } = await sb
      .from('notifications')
      .update({ read: true })
      .eq('user_id', user.id)
      .eq('read', false)
      .select('id');
    throwIfSupabaseError(error, 'marking all notifications read');

    return sendSuccess({ updated: (data || []).length });
  } catch (err) {
    return handleRouteError(err);
  }
}
