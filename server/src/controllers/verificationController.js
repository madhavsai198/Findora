import { getSupabase } from '../config/db.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordAuditLog } from '../services/auditService.js';
import { createUserNotification } from '../services/notificationService.js';
import { throwIfSupabaseError } from '../utils/supabaseErrors.js';

function sanitizeVerificationForClient(row) {
  return {
    _id: row.id,
    matchId: row.match_id,
    attemptNumber: row.attempt_number,
    challenges: (row.challenges || []).map((c) => ({
      challengeId: c.challengeId,
      question: c.question,
      claimantAnswer: c.claimantAnswer || '',
    })),
    verdict: row.verdict,
    neverImageOnlyChecked: row.never_image_only_checked,
    updatedAt: row.updated_at,
  };
}

export async function initiateVerification(req, res, next) {
  try {
    const sb = getSupabase();
    const { matchId } = req.body;
    if (!matchId) {
      return next(new AppError(400, 'VALIDATION_ERROR', 'matchId is required.'));
    }

    const { data: match, error: mErr } = await sb
      .from('matches')
      .select('*')
      .eq('id', matchId)
      .maybeSingle();
    throwIfSupabaseError(mErr, 'finding match for verification');

    if (!match) {
      return next(new AppError(404, 'MATCH_NOT_FOUND', 'Candidate match not found.'));
    }

    if (match.lost_user_id !== req.user.id && req.user.role !== 'ADMIN') {
      return next(new AppError(403, 'FORBIDDEN', 'Only the claimant owner can initiate verification.'));
    }

    const { count: existingAttempts, error: countErr } = await sb
      .from('verifications')
      .select('id', { count: 'exact', head: true })
      .eq('match_id', match.id)
      .eq('claimant_user_id', req.user.id);
    throwIfSupabaseError(countErr, 'counting verification attempts');

    if ((existingAttempts ?? 0) >= 3) {
      return next(
        new AppError(
          429,
          'MAX_VERIFICATION_ATTEMPTS',
          'Maximum 3 verification attempts reached. Case escalated for admin review.'
        )
      );
    }

    const { data: verification, error: createErr } = await sb
      .from('verifications')
      .insert({
        match_id: match.id,
        claimant_user_id: req.user.id,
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
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'VERIFICATION_INITIATED',
      resourceType: 'Verification',
      resourceId: verification.id,
      ipAddress: req.ip,
    });

    await createUserNotification({
      userId: req.user.id,
      type: 'VERIFICATION_REQUIRED',
      title: 'Ownership Verification Initiated',
      message: 'Please answer the non-visual ownership challenge questions to verify your claim.',
      linkTo: `/verification/${match.id}`,
      metadata: { matchId: match.id, verificationId: verification.id },
    });

    return sendSuccess(res, sanitizeVerificationForClient(verification), 201);
  } catch (err) {
    return next(err);
  }
}

export async function submitVerificationResponses(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: verification, error: findErr } = await sb
      .from('verifications')
      .select('*')
      .eq('id', req.params.verificationId)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding verification');

    if (!verification) {
      return next(new AppError(404, 'VERIFICATION_NOT_FOUND', 'Verification session not found.'));
    }

    if (verification.claimant_user_id !== req.user.id && req.user.role !== 'ADMIN') {
      return next(
        new AppError(403, 'FORBIDDEN', 'You cannot submit answers for another user’s verification.')
      );
    }

    if (verification.verdict === 'VERIFIED') {
      return next(new AppError(409, 'ALREADY_VERIFIED', 'This verification has already passed.'));
    }

    const answerMap = new Map(req.body.answers.map((a) => [a.challengeId, a.answer]));
    const updatedChallenges = (verification.challenges || []).map((c) => ({
      ...c,
      claimantAnswer: answerMap.get(c.challengeId) ?? c.claimantAnswer,
    }));

    const { data: updated, error: updErr } = await sb
      .from('verifications')
      .update({
        challenges: updatedChallenges,
        secondary_proof_note: req.body.secondaryProofNote || '',
        verdict: 'PENDING_AI_EVALUATION',
        never_image_only_checked: true,
      })
      .eq('id', req.params.verificationId)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'submitting verification answers');

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'VERIFICATION_SUBMITTED',
      resourceType: 'Verification',
      resourceId: updated.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, sanitizeVerificationForClient(updated));
  } catch (err) {
    return next(err);
  }
}

export async function getVerificationStatus(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: verification, error: findErr } = await sb
      .from('verifications')
      .select('*')
      .eq('id', req.params.verificationId)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'fetching verification');

    if (!verification) {
      return next(new AppError(404, 'VERIFICATION_NOT_FOUND', 'Verification session not found.'));
    }

    const { data: match, error: mErr } = await sb
      .from('matches')
      .select('found_user_id')
      .eq('id', verification.match_id)
      .maybeSingle();
    throwIfSupabaseError(mErr, 'fetching verification match');

    const isParticipant =
      verification.claimant_user_id === req.user.id ||
      (match && match.found_user_id === req.user.id) ||
      req.user.role === 'ADMIN';

    if (!isParticipant) {
      return next(new AppError(403, 'FORBIDDEN', 'Not authorized to view this verification session.'));
    }

    return sendSuccess(res, sanitizeVerificationForClient(verification));
  } catch (err) {
    return next(err);
  }
}
