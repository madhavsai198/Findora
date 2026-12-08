import crypto from 'node:crypto';
import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { recordAuditLog } from '@/lib/server/audit';
import { createUserNotification } from '@/lib/server/notifications';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { setupRecoverySchema } from '@/lib/server/validators';
import { serializeRecovery } from '@/lib/server/serializers';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(req);
    const { id: matchId } = await context.params;
    assertValidUuid(matchId, 'matchId');

    const body = setupRecoverySchema.parse(await req.json());
    const sb = getSupabase();

    const { data: match, error: mErr } = await sb
      .from('matches')
      .select('*')
      .eq('id', matchId)
      .maybeSingle();
    throwIfSupabaseError(mErr, 'finding match for recovery');

    if (!match) throw new AppError(404, 'MATCH_NOT_FOUND', 'Match not found.');
    if (match.lost_user_id !== user.id && match.found_user_id !== user.id && user.role !== 'ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'Only match participants can schedule recovery.');
    }

    const { data: verification, error: vErr } = await sb
      .from('verifications')
      .select('*')
      .eq('match_id', match.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    throwIfSupabaseError(vErr, 'checking verification gate');

    if (
      !verification ||
      verification.verdict !== 'VERIFIED' ||
      !verification.never_image_only_checked
    ) {
      throw new AppError(
        403,
        'VERIFICATION_REQUIRED',
        'Recovery cannot be scheduled until non-visual ownership verification passes.'
      );
    }

    const { data: existing, error: exErr } = await sb
      .from('recoveries')
      .select('*')
      .eq('match_id', match.id)
      .maybeSingle();
    throwIfSupabaseError(exErr, 'checking existing recovery session');

    if (existing) {
      return sendSuccess(serializeRecovery(existing, user.id));
    }

    const rawCode = `FND-${crypto.randomInt(1000, 9999)}`;
    const codeHash = crypto.createHash('sha256').update(rawCode).digest('hex');

    const { data: configuredDesks } = await sb
      .from('event_locations')
      .select('name')
      .eq('active', true)
      .eq('is_safe_handoff_desk', true)
      .limit(5);

    const deskNames = (configuredDesks || []).map((d: Record<string, any>) => d.name);
    const suggestedLocations = [
      body.preferredLocation,
      ...deskNames.filter((n: string) => n !== body.preferredLocation),
    ];

    const { data: session, error: createErr } = await sb
      .from('recoveries')
      .insert({
        match_id: match.id,
        verification_id: verification.id,
        owner_id: match.lost_user_id,
        finder_id: match.found_user_id,
        handoff_method: body.handoffMethod,
        suggested_locations: suggestedLocations,
        scheduled_window: body.scheduledStart
          ? { start: body.scheduledStart.toISOString(), end: null }
          : null,
        handoff_token_hash: codeHash,
        handoff_code_display: rawCode,
        status: 'SCHEDULED',
      })
      .select('*')
      .single();
    throwIfSupabaseError(createErr, 'creating recovery session');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'RECOVERY_SCHEDULED',
      resourceType: 'Recovery',
      resourceId: session.id,
      ipAddress: getClientIp(req),
    });

    await Promise.all([
      createUserNotification({
        userId: session.owner_id,
        type: 'RECOVERY_UPDATE',
        title: 'Item Ready for Collection',
        message: `Safe handoff scheduled at ${body.preferredLocation}. Use code ${rawCode} during pickup.`,
        linkTo: '/recovery',
        metadata: { recoveryId: session.id },
      }),
      createUserNotification({
        userId: session.finder_id,
        type: 'RECOVERY_UPDATE',
        title: 'Handoff Scheduled',
        message: `Owner scheduled collection at ${body.preferredLocation}. Request their handoff code at return.`,
        linkTo: '/recovery',
        metadata: { recoveryId: session.id },
      }),
    ]);

    return sendSuccess(serializeRecovery(session, user.id), 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
