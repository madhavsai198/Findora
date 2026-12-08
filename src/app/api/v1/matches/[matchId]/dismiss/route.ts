import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { recordAuditLog } from '@/lib/server/audit';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';

export async function POST(req: NextRequest, context: { params: Promise<{ matchId: string }> }) {
  try {
    const { user } = await requireAuth(req);
    const { matchId } = await context.params;
    assertValidUuid(matchId, 'match id');

    const sb = getSupabase();
    const { data: match, error: findErr } = await sb
      .from('matches')
      .select('*')
      .eq('id', matchId)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding match to dismiss');

    if (!match) throw new AppError(404, 'MATCH_NOT_FOUND', 'Match record not found.');
    const isParticipant =
      match.lost_user_id === user.id || match.found_user_id === user.id || user.role === 'ADMIN';
    if (!isParticipant) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to dismiss this match.');
    }

    const { data: updated, error: updErr } = await sb
      .from('matches')
      .update({ status: 'DISMISSED' })
      .eq('id', matchId)
      .select('id, status')
      .single();
    throwIfSupabaseError(updErr, 'dismissing match');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'MATCH_DISMISSED',
      resourceType: 'Match',
      resourceId: updated.id,
      ipAddress: getClientIp(req),
    });

    return sendSuccess({ matchId: updated.id, status: updated.status });
  } catch (err) {
    return handleRouteError(err);
  }
}
