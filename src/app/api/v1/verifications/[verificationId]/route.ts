import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, handleRouteError, sendSuccess } from '@/lib/server/http';
import { sanitizeVerification } from '@/lib/server/serializers';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ verificationId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { verificationId } = await context.params;
    assertValidUuid(verificationId, 'verificationId');

    const sb = getSupabase();
    const { data: verification, error: findErr } = await sb
      .from('verifications')
      .select('*')
      .eq('id', verificationId)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'fetching verification');

    if (!verification) {
      throw new AppError(404, 'VERIFICATION_NOT_FOUND', 'Verification session not found.');
    }

    const { data: match, error: mErr } = await sb
      .from('matches')
      .select('found_user_id')
      .eq('id', verification.match_id)
      .maybeSingle();
    throwIfSupabaseError(mErr, 'fetching verification match');

    const isParticipant =
      verification.claimant_user_id === user.id ||
      (match && match.found_user_id === user.id) ||
      user.role === 'ADMIN';

    if (!isParticipant) {
      throw new AppError(403, 'FORBIDDEN', 'Not authorized to view this verification session.');
    }

    return sendSuccess(sanitizeVerification(verification));
  } catch (err) {
    return handleRouteError(err);
  }
}
