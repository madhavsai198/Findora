import crypto from 'node:crypto';
import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { recordAuditLog } from '@/lib/server/audit';
import { createUserNotification } from '@/lib/server/notifications';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { confirmHandoffSchema } from '@/lib/server/validators';
import { serializeRecovery } from '@/lib/server/serializers';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(req);
    const { id: sessionId } = await context.params;
    assertValidUuid(sessionId, 'sessionId');

    const body = confirmHandoffSchema.parse(await req.json());
    const sb = getSupabase();

    const { data: session, error: findErr } = await sb
      .from('recoveries')
      .select('*')
      .eq('id', sessionId)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding recovery session');

    if (!session) throw new AppError(404, 'RECOVERY_NOT_FOUND', 'Recovery session not found.');
    const isParticipant =
      session.owner_id === user.id || session.finder_id === user.id || user.role === 'ADMIN';
    if (!isParticipant) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to access this recovery session.');
    }

    const submittedHash = crypto
      .createHash('sha256')
      .update(body.handoffCode.trim().toUpperCase())
      .digest('hex');

    if (submittedHash !== session.handoff_token_hash) {
      throw new AppError(400, 'INVALID_HANDOFF_CODE', 'The confirmation code does not match.');
    }

    const completedAt = new Date().toISOString();
    const { data: updated, error: updErr } = await sb
      .from('recoveries')
      .update({ status: 'COMPLETED', completed_at: completedAt })
      .eq('id', sessionId)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'completing recovery');

    const { data: match } = await sb
      .from('matches')
      .select('*')
      .eq('id', session.match_id)
      .maybeSingle();

    if (match) {
      if (match.lost_report_id) {
        await sb.from('lost_reports').update({ status: 'RESOLVED' }).eq('id', match.lost_report_id);
      }
      if (match.belonging_id) {
        await sb
          .from('belongings')
          .update({ status: 'RECOVERED', active_lost_report_id: null })
          .eq('id', match.belonging_id);
      }
      await sb
        .from('found_reports')
        .update({ status: 'RESOLVED', available_for_future_matching: false })
        .eq('id', match.found_report_id);
    }

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'RECOVERY_COMPLETED',
      resourceType: 'Recovery',
      resourceId: updated.id,
      ipAddress: getClientIp(req),
    });

    await Promise.all([
      createUserNotification({
        userId: updated.owner_id,
        type: 'RECOVERY_UPDATE',
        title: 'Item Successfully Returned',
        message: 'Handoff code verified. Your item has been marked as returned and resolved.',
        linkTo: '/recovery',
        metadata: { recoveryId: updated.id },
      }),
      createUserNotification({
        userId: updated.finder_id,
        type: 'RECOVERY_UPDATE',
        title: 'Return Completed',
        message: 'Thank you for returning the item safely. Case closed.',
        linkTo: '/recovery',
        metadata: { recoveryId: updated.id },
      }),
    ]);

    return sendSuccess(serializeRecovery(updated, user.id));
  } catch (err) {
    return handleRouteError(err);
  }
}
