import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, handleRouteError, sendSuccess } from '@/lib/server/http';
import { serializeMatch } from '@/lib/server/serializers';

export async function GET(req: NextRequest, context: { params: Promise<{ matchId: string }> }) {
  try {
    const { user } = await requireAuth(req);
    const { matchId } = await context.params;
    assertValidUuid(matchId, 'match id');

    const sb = getSupabase();
    const { data: match, error } = await sb
      .from('matches')
      .select('*')
      .eq('id', matchId)
      .maybeSingle();
    throwIfSupabaseError(error, 'fetching match');

    if (!match) throw new AppError(404, 'MATCH_NOT_FOUND', 'Match record not found.');

    const isParticipant =
      match.lost_user_id === user.id || match.found_user_id === user.id || user.role === 'ADMIN';
    if (!isParticipant) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to view this match.');
    }

    return sendSuccess(await serializeMatch(match));
  } catch (err) {
    return handleRouteError(err);
  }
}
