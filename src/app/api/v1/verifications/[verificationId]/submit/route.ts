import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { recordAuditLog } from '@/lib/server/audit';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { submitVerificationSchema } from '@/lib/server/validators';
import { sanitizeVerification } from '@/lib/server/serializers';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ verificationId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { verificationId } = await context.params;
    assertValidUuid(verificationId, 'verificationId');

    const body = submitVerificationSchema.parse(await req.json());
    const sb = getSupabase();

    const { data: verification, error: findErr } = await sb
      .from('verifications')
      .select('*')
      .eq('id', verificationId)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding verification');

    if (!verification) {
      throw new AppError(404, 'VERIFICATION_NOT_FOUND', 'Verification session not found.');
    }
    if (verification.claimant_user_id !== user.id && user.role !== 'ADMIN') {
      throw new AppError(
        403,
        'FORBIDDEN',
        'You cannot submit answers for another user’s verification.'
      );
    }
    if (verification.verdict === 'VERIFIED') {
      throw new AppError(409, 'ALREADY_VERIFIED', 'This verification has already passed.');
    }

    const answerMap = new Map(body.answers.map((a) => [a.challengeId, a.answer]));
    const updatedChallenges = (verification.challenges || []).map((c: Record<string, any>) => ({
      ...c,
      claimantAnswer: answerMap.get(c.challengeId) ?? c.claimantAnswer,
    }));

    const { data: updated, error: updErr } = await sb
      .from('verifications')
      .update({
        challenges: updatedChallenges,
        secondary_proof_note: body.secondaryProofNote || '',
        verdict: 'NEEDS_HUMAN_REVIEW',
        never_image_only_checked: true,
      })
      .eq('id', verificationId)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'submitting verification answers');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'VERIFICATION_SUBMITTED',
      resourceType: 'Verification',
      resourceId: updated.id,
      ipAddress: getClientIp(req),
    });

    return sendSuccess(sanitizeVerification(updated));
  } catch (err) {
    return handleRouteError(err);
  }
}
