import crypto from 'crypto';
import { getSupabase } from '../config/db.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { recordAuditLog } from '../services/auditService.js';
import { createUserNotification } from '../services/notificationService.js';
import { throwIfSupabaseError } from '../utils/supabaseErrors.js';

function assertRecoveryAccess(session, user) {
  const isParticipant =
    session.owner_id === user.id || session.finder_id === user.id || user.role === 'ADMIN';
  if (!isParticipant) {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to access this recovery session.');
  }
}

function serializeRecovery(row, userId) {
  const isOwner = row.owner_id === userId;
  return {
    _id: row.id,
    matchId: row.match_id,
    handoffMethod: row.handoff_method,
    suggestedLocations: row.suggested_locations || [],
    scheduledWindow: row.scheduled_window,
    ...(isOwner ? { handoffCodeDisplay: row.handoff_code_display } : {}),
    status: row.status,
    messages: (row.messages || []).map((m) => ({
      senderRole: m.senderRole,
      body: m.body,
      sentAt: m.sentAt,
    })),
    completedAt: row.completed_at,
    updatedAt: row.updated_at,
  };
}

export async function listMyRecoverySessions(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: sessions, error } = await sb
      .from('recoveries')
      .select('*')
      .or(`owner_id.eq.${req.user.id},finder_id.eq.${req.user.id}`)
      .order('updated_at', { ascending: false });
    throwIfSupabaseError(error, 'listing recovery sessions');

    return sendSuccess(
      res,
      (sessions || []).map((s) => serializeRecovery(s, req.user.id))
    );
  } catch (err) {
    return next(err);
  }
}

export async function setupRecoverySession(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: match, error: mErr } = await sb
      .from('matches')
      .select('*')
      .eq('id', req.params.matchId)
      .maybeSingle();
    throwIfSupabaseError(mErr, 'finding match for recovery');

    if (!match) {
      return next(new AppError(404, 'MATCH_NOT_FOUND', 'Match not found.'));
    }

    if (
      match.lost_user_id !== req.user.id &&
      match.found_user_id !== req.user.id &&
      req.user.role !== 'ADMIN'
    ) {
      return next(new AppError(403, 'FORBIDDEN', 'Only match participants can schedule recovery.'));
    }

    const { data: verification, error: vErr } = await sb
      .from('verifications')
      .select('*')
      .eq('match_id', match.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    throwIfSupabaseError(vErr, 'checking verification gate');

    if (!verification || verification.verdict !== 'VERIFIED' || !verification.never_image_only_checked) {
      return next(
        new AppError(
          403,
          'VERIFICATION_REQUIRED',
          'Recovery cannot be scheduled until non-visual ownership verification passes.'
        )
      );
    }

    const { data: existing, error: exErr } = await sb
      .from('recoveries')
      .select('*')
      .eq('match_id', match.id)
      .maybeSingle();
    throwIfSupabaseError(exErr, 'checking existing recovery session');

    if (existing) {
      return sendSuccess(res, serializeRecovery(existing, req.user.id));
    }

    const rawCode = `FND-${crypto.randomInt(1000, 9999)}`;
    const codeHash = crypto.createHash('sha256').update(rawCode).digest('hex');

    // Load admin-configured active safe handoff desks from event_locations
    const { data: configuredDesks } = await sb
      .from('event_locations')
      .select('name')
      .eq('active', true)
      .eq('is_safe_handoff_desk', true)
      .limit(5);

    const deskNames = (configuredDesks || []).map((d) => d.name);
    const suggestedLocations = [
      req.body.preferredLocation,
      ...deskNames.filter((n) => n !== req.body.preferredLocation),
    ];

    const { data: session, error: createErr } = await sb
      .from('recoveries')
      .insert({
        match_id: match.id,
        verification_id: verification.id,
        owner_id: match.lost_user_id,
        finder_id: match.found_user_id,
        handoff_method: req.body.handoffMethod,
        suggested_locations: suggestedLocations,
        scheduled_window: req.body.scheduledStart
          ? { start: new Date(req.body.scheduledStart).toISOString(), end: null }
          : null,
        handoff_token_hash: codeHash,
        handoff_code_display: rawCode,
        status: 'SCHEDULED',
      })
      .select('*')
      .single();
    throwIfSupabaseError(createErr, 'creating recovery session');

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'RECOVERY_SCHEDULED',
      resourceType: 'Recovery',
      resourceId: session.id,
      ipAddress: req.ip,
    });

    await Promise.all([
      createUserNotification({
        userId: session.owner_id,
        type: 'RECOVERY_UPDATE',
        title: 'Item Ready for Collection',
        message: `Safe handoff scheduled at ${req.body.preferredLocation}. Use code ${rawCode} during pickup.`,
        linkTo: '/recovery',
        metadata: { recoveryId: session.id },
      }),
      createUserNotification({
        userId: session.finder_id,
        type: 'RECOVERY_UPDATE',
        title: 'Handoff Scheduled',
        message: `Owner scheduled collection at ${req.body.preferredLocation}. Request their handoff code at return.`,
        linkTo: '/recovery',
        metadata: { recoveryId: session.id },
      }),
    ]);

    return sendSuccess(res, serializeRecovery(session, req.user.id), 201);
  } catch (err) {
    return next(err);
  }
}

export async function sendRecoveryMessage(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: session, error: findErr } = await sb
      .from('recoveries')
      .select('*')
      .eq('id', req.params.sessionId)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding recovery session');

    if (!session) {
      return next(new AppError(404, 'RECOVERY_NOT_FOUND', 'Recovery session not found.'));
    }

    assertRecoveryAccess(session, req.user);

    const senderRole = session.owner_id === req.user.id ? 'OWNER' : 'FINDER';
    const nextMessages = [
      ...(session.messages || []),
      {
        senderId: req.user.id,
        senderRole,
        body: req.body.body,
        sentAt: new Date().toISOString(),
      },
    ];

    const { data: updated, error: updErr } = await sb
      .from('recoveries')
      .update({ messages: nextMessages })
      .eq('id', req.params.sessionId)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating recovery messages');

    return sendSuccess(res, serializeRecovery(updated, req.user.id));
  } catch (err) {
    return next(err);
  }
}

export async function confirmHandoff(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: session, error: findErr } = await sb
      .from('recoveries')
      .select('*')
      .eq('id', req.params.sessionId)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding recovery session');

    if (!session) {
      return next(new AppError(404, 'RECOVERY_NOT_FOUND', 'Recovery session not found.'));
    }

    assertRecoveryAccess(session, req.user);

    const submittedHash = crypto
      .createHash('sha256')
      .update(req.body.handoffCode.trim().toUpperCase())
      .digest('hex');

    if (submittedHash !== session.handoff_token_hash) {
      return next(new AppError(400, 'INVALID_HANDOFF_CODE', 'The confirmation code does not match.'));
    }

    const completedAt = new Date().toISOString();
    const { data: updated, error: updErr } = await sb
      .from('recoveries')
      .update({ status: 'COMPLETED', completed_at: completedAt })
      .eq('id', req.params.sessionId)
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
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'RECOVERY_COMPLETED',
      resourceType: 'Recovery',
      resourceId: updated.id,
      ipAddress: req.ip,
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

    return sendSuccess(res, serializeRecovery(updated, req.user.id));
  } catch (err) {
    return next(err);
  }
}
