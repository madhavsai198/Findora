import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { recordAuditLog } from '@/lib/server/audit';
import { createUserNotification } from '@/lib/server/notifications';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';

import { sanitizeVerification } from '@/lib/server/serializers';

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);
    const body = await req.json();
    const matchId = assertValidUuid(String(body?.matchId || ''), 'matchId');

    const sb = getSupabase();
    const { data: match, error: mErr } = await sb
      .from('matches')
      .select('*')
      .eq('id', matchId)
      .maybeSingle();
    throwIfSupabaseError(mErr, 'finding match for verification');

    if (!match) throw new AppError(404, 'MATCH_NOT_FOUND', 'Candidate match not found.');
    if (match.lost_user_id !== user.id && user.role !== 'ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'Only the claimant owner can initiate verification.');
    }

    const { count: existingAttempts, error: countErr } = await sb
      .from('verifications')
      .select('id', { count: 'exact', head: true })
      .eq('match_id', match.id)
      .eq('claimant_user_id', user.id);
    throwIfSupabaseError(countErr, 'counting verification attempts');

    if ((existingAttempts ?? 0) >= 3) {
      throw new AppError(
        429,
        'MAX_VERIFICATION_ATTEMPTS',
        'Maximum 3 verification attempts reached. Case escalated for admin review.'
      );
    }

    const { data: verification, error: createErr } = await sb
      .from('verifications')
      .insert({
        match_id: match.id,
        claimant_user_id: user.id,
        attempt_number: (existingAttempts ?? 0) + 1,
        challenges: [
          {
            challengeId: 'proof-1',
            question:
              'Describe any hidden interior contents, stickers, markings, or partial serial characters that are not visible in public summaries.',
            sourceBasis: 'NON_VISUAL_PROOF_GATE',
          },
        ],
        verdict: 'PENDING_ANSWERS',
        never_image_only_checked: true,
      })
      .select('*')
      .single();
    throwIfSupabaseError(createErr, 'creating verification');

    const { error: updMatchErr } = await sb
      .from('matches')
      .update({ status: 'CLAIM_INITIATED' })
      .eq('id', match.id);
    throwIfSupabaseError(updMatchErr, 'updating match claim status');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'VERIFICATION_INITIATED',
      resourceType: 'Verification',
      resourceId: verification.id,
      ipAddress: getClientIp(req),
    });

    await createUserNotification({
      userId: user.id,
      type: 'VERIFICATION_REQUIRED',
      title: 'Ownership Verification Initiated',
      message: 'Please answer the non-visual ownership challenge questions to verify your claim.',
      linkTo: `/verification/${match.id}`,
      metadata: { matchId: match.id, verificationId: verification.id },
    });

    return sendSuccess(sanitizeVerification(verification), 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
