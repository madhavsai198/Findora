import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, handleRouteError, sendSuccess } from '@/lib/server/http';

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
    throwIfSupabaseError(error, 'fetching match status');

    if (!match) throw new AppError(404, 'MATCH_NOT_FOUND', 'Match record not found.');
    const isParticipant =
      match.lost_user_id === user.id || match.found_user_id === user.id || user.role === 'ADMIN';
    if (!isParticipant) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to view this match.');
    }

    const { data: latestVerification, error: vErr } = await sb
      .from('verifications')
      .select('verdict, never_image_only_checked')
      .eq('match_id', match.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    throwIfSupabaseError(vErr, 'fetching latest verification');

    return sendSuccess({
      matchId: match.id,
      status: match.status,
      verificationVerdict: latestVerification?.verdict || 'NOT_STARTED',
      recoveryUnlocked:
        latestVerification?.verdict === 'VERIFIED' &&
        latestVerification?.never_image_only_checked === true,
      updatedAt: match.updated_at,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
