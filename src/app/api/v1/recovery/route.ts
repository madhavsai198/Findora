import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { throwIfSupabaseError } from '@/lib/server/errors';
import { handleRouteError, sendSuccess } from '@/lib/server/http';

import { serializeRecovery } from '@/lib/server/serializers';

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);
    const sb = getSupabase();

    const { data: sessions, error } = await sb
      .from('recoveries')
      .select('*')
      .or(`owner_id.eq.${user.id},finder_id.eq.${user.id}`)
      .order('updated_at', { ascending: false });
    throwIfSupabaseError(error, 'listing recovery sessions');

    return sendSuccess(
      (sessions || []).map((s: Record<string, any>) => serializeRecovery(s, user.id))
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
