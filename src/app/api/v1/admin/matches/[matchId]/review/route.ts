import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { recordAuditLog } from '@/lib/server/audit';
import { createUserNotification } from '@/lib/server/notifications';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { adminResolveReviewSchema } from '@/lib/server/validators';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ matchId: string }> }
) {
  try {
    const { user } = await requireAdmin(req);
    const { matchId } = await context.params;
    assertValidUuid(matchId, 'matchId');

    const body = adminResolveReviewSchema.parse(await req.json());
    const sb = getSupabase();

    const { data: match, error: findErr } = await sb
      .from('matches')
      .select('*')
      .eq('id', matchId)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding match for admin review');

    if (!match) throw new AppError(404, 'MATCH_NOT_FOUND', 'Match not found.');

    const nextStatus =
      body.decision === 'REJECT'
        ? 'DISMISSED'
        : body.decision === 'ESCALATE'
          ? 'PENDING_REVIEW'
          : 'CLAIM_INITIATED';

    const { data: updated, error: updErr } = await sb
      .from('matches')
      .update({ status: nextStatus })
      .eq('id', match.id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating match status by admin');

    await createUserNotification({
      userId: match.lost_user_id,
      type: 'MATCH_FOUND',
      title:
        body.decision === 'REJECT'
          ? 'Candidate Match Dismissed by Moderator'
          : 'Match Ready for Ownership Verification',
      message:
        body.decision === 'REJECT'
          ? `An administrator dismissed a candidate match.${body.notes ? ` Reason: ${body.notes}` : ''}`
          : 'An administrator cleared a candidate match for ownership verification. Submit proof to claim.',
      linkTo: body.decision === 'REJECT' ? '/investigations' : `/verification/${match.id}`,
      metadata: { matchId: match.id, decision: body.decision },
    });

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: `ADMIN_MATCH_${body.decision}`,
      resourceType: 'Match',
      resourceId: match.id,
      ipAddress: getClientIp(req),
      metadata: { notes: body.notes },
    });

    return sendSuccess({ ...updated, _id: updated.id });
  } catch (err) {
    return handleRouteError(err);
  }
}
