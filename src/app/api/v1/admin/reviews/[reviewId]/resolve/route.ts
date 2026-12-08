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
  context: { params: Promise<{ reviewId: string }> }
) {
  try {
    const { user } = await requireAdmin(req);
    const { reviewId } = await context.params;
    assertValidUuid(reviewId, 'reviewId');

    const body = adminResolveReviewSchema.parse(await req.json());
    const sb = getSupabase();

    const { data: verification, error: findErr } = await sb
      .from('verifications')
      .select('*')
      .eq('id', reviewId)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding verification review');

    if (!verification) throw new AppError(404, 'REVIEW_NOT_FOUND', 'Review item not found.');

    const nextVerdict =
      body.decision === 'APPROVE'
        ? 'VERIFIED'
        : body.decision === 'REJECT'
          ? 'REJECTED'
          : 'NEEDS_HUMAN_REVIEW';

    const { data: updated, error: updErr } = await sb
      .from('verifications')
      .update({
        verdict: nextVerdict,
        reviewed_by: 'ADMIN',
        admin_notes: body.notes || '',
      })
      .eq('id', reviewId)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'resolving verification review');

    if (body.decision === 'APPROVE' || body.decision === 'REJECT') {
      await sb
        .from('matches')
        .update({ status: body.decision === 'APPROVE' ? 'VERIFIED' : 'REJECTED' })
        .eq('id', verification.match_id);

      await createUserNotification({
        userId: verification.claimant_user_id,
        type: 'VERIFICATION_RESULT',
        title:
          body.decision === 'APPROVE'
            ? 'Ownership Verification Approved'
            : 'Ownership Verification Rejected',
        message:
          body.decision === 'APPROVE'
            ? `Your ownership verification was approved by an administrator. Proceed to Safe Return Handoff.${
                body.notes ? ` Note: ${body.notes}` : ''
              }`
            : `Your ownership verification was rejected by an administrator.${
                body.notes ? ` Reason: ${body.notes}` : ''
              }`,
        linkTo: body.decision === 'APPROVE' ? '/recovery' : '/investigations',
        metadata: {
          verificationId: updated.id,
          matchId: verification.match_id,
          decision: body.decision,
        },
      });
    }

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: `ADMIN_REVIEW_${body.decision}`,
      resourceType: 'Verification',
      resourceId: updated.id,
      ipAddress: getClientIp(req),
      metadata: { notes: body.notes },
    });

    return sendSuccess({
      _id: updated.id,
      kind: 'DISPUTED_CLAIM',
      title: `Verification Review (Attempt #${updated.attempt_number})`,
      summary: updated.admin_notes || `Resolved by admin (${body.decision})`,
      severity: 'HIGH',
      status: updated.verdict,
      createdAt: updated.created_at,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
