import { getSupabase } from '../config/db.js';
import { env } from '../config/env.js';
import { toSafeUser } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js';
import { recordAuditLog } from '../services/auditService.js';
import { createUserNotification } from '../services/notificationService.js';
import { throwIfSupabaseError } from '../utils/supabaseErrors.js';

const LOST_STATUSES = new Set([
  'OPEN',
  'MATCH_FOUND',
  'VERIFYING',
  'RECOVERY_IN_PROGRESS',
  'RESOLVED',
  'CANCELLED',
]);
const FOUND_STATUSES = new Set([
  'OPEN',
  'MATCH_FOUND',
  'VERIFYING',
  'RECOVERY_IN_PROGRESS',
  'RESOLVED',
  'WITHDRAWN',
]);

async function probeAiServiceHealth() {
  try {
    const resp = await fetch(`${env.AI_SERVICE_URL.replace(/\/$/, '')}/health?probe=false`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!resp.ok) {
      return { status: 'degraded', degradedMode: true };
    }
    const json = await resp.json();
    return {
      status: json?.status || 'ok',
      degradedMode: Boolean(json?.degradedMode),
    };
  } catch {
    return { status: 'offline', degradedMode: true };
  }
}

export async function getAdminOverview(req, res, next) {
  try {
    const sb = getSupabase();

    const [
      usersRes,
      belRes,
      lostRes,
      foundRes,
      pendingLostRes,
      pendingFoundRes,
      disputedRes,
      potentialMatchesRes,
      verifiedMatchesRes,
      returnedRes,
      activeEventsRes,
      aiServiceHealth,
    ] = await Promise.all([
      sb.from('users').select('id', { count: 'exact', head: true }),
      sb.from('belongings').select('id', { count: 'exact', head: true }),
      sb.from('lost_reports').select('id', { count: 'exact', head: true }),
      sb.from('found_reports').select('id', { count: 'exact', head: true }),
      sb
        .from('lost_reports')
        .select('id', { count: 'exact', head: true })
        .in('status', ['OPEN', 'MATCH_FOUND', 'VERIFYING']),
      sb
        .from('found_reports')
        .select('id', { count: 'exact', head: true })
        .in('status', ['OPEN', 'MATCH_FOUND', 'VERIFYING']),
      sb
        .from('verifications')
        .select('id', { count: 'exact', head: true })
        .eq('verdict', 'NEEDS_HUMAN_REVIEW'),
      sb
        .from('matches')
        .select('id', { count: 'exact', head: true })
        .in('status', ['PENDING_REVIEW', 'CLAIM_INITIATED']),
      sb
        .from('matches')
        .select('id', { count: 'exact', head: true })
        .in('status', ['VERIFIED', 'COMPLETED']),
      sb
        .from('recoveries')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'COMPLETED'),
      sb
        .from('events')
        .select('id', { count: 'exact', head: true })
        .eq('active', true),
      probeAiServiceHealth(),
    ]);

    throwIfSupabaseError(
      usersRes.error ||
        belRes.error ||
        lostRes.error ||
        foundRes.error ||
        pendingLostRes.error ||
        pendingFoundRes.error ||
        disputedRes.error ||
        potentialMatchesRes.error ||
        verifiedMatchesRes.error ||
        returnedRes.error ||
        activeEventsRes.error,
      'fetching admin overview'
    );

    const pendingLost = pendingLostRes.count ?? 0;
    const pendingFound = pendingFoundRes.count ?? 0;

    return sendSuccess(res, {
      totalUsers: usersRes.count ?? 0,
      registeredItems: belRes.count ?? 0,
      lostReports: lostRes.count ?? 0,
      foundReports: foundRes.count ?? 0,
      pendingInvestigations: pendingLost,
      unresolvedReports: pendingLost + pendingFound,
      disputedClaims: disputedRes.count ?? 0,
      potentialMatches: potentialMatchesRes.count ?? 0,
      verifiedMatches: verifiedMatchesRes.count ?? 0,
      returnedItems: returnedRes.count ?? 0,
      activeEvents: activeEventsRes.count ?? 0,
      aiServiceHealth,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAdminReports(req, res, next) {
  try {
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.query);
    const type = String(req.query.type || 'ALL').toUpperCase();
    const statusFilter = req.query.status ? String(req.query.status).toUpperCase() : '';
    const eventFilter = req.query.eventId ? String(req.query.eventId) : '';
    const scopeFilter = req.query.scope ? String(req.query.scope).toLowerCase() : '';

    const applyFilterList = (rows) =>
      rows.filter((r) => {
        if (statusFilter && r.status !== statusFilter) return false;
        if (scopeFilter === 'campus' && r.event_id) return false;
        if (scopeFilter === 'event' && !r.event_id) return false;
        if (eventFilter && r.event_id !== eventFilter) return false;
        return true;
      });

    if (type === 'LOST') {
      const { data, error } = await sb
        .from('lost_reports')
        .select('*')
        .order('created_at', { ascending: false });
      throwIfSupabaseError(error, 'listing admin lost reports');
      const filtered = applyFilterList(data || []);
      const paged = filtered.slice(skip, skip + limit).map((r) => ({
        ...r,
        _id: r.id,
        reportType: 'LOST',
        location: { label: r.location_label, zone: r.location_zone },
        createdAt: r.created_at,
      }));
      return sendSuccess(res, paged, 200, buildPaginationMeta(page, limit, filtered.length));
    }

    if (type === 'FOUND') {
      const { data, error } = await sb
        .from('found_reports')
        .select('*')
        .order('created_at', { ascending: false });
      throwIfSupabaseError(error, 'listing admin found reports');
      const filtered = applyFilterList(data || []);
      const paged = filtered.slice(skip, skip + limit).map((r) => ({
        ...r,
        _id: r.id,
        reportType: 'FOUND',
        location: { label: r.location_label, zone: r.location_zone },
        createdAt: r.created_at,
      }));
      return sendSuccess(res, paged, 200, buildPaginationMeta(page, limit, filtered.length));
    }

    const [lostRes, foundRes] = await Promise.all([
      sb.from('lost_reports').select('*').order('created_at', { ascending: false }).limit(100),
      sb.from('found_reports').select('*').order('created_at', { ascending: false }).limit(100),
    ]);
    throwIfSupabaseError(lostRes.error || foundRes.error, 'listing admin combined reports');

    const combined = [
      ...applyFilterList(lostRes.data || []).map((r) => ({
        ...r,
        _id: r.id,
        eventId: r.event_id || null,
        reportType: 'LOST',
        location: { label: r.location_label, zone: r.location_zone },
        createdAt: r.created_at,
      })),
      ...applyFilterList(foundRes.data || []).map((r) => ({
        ...r,
        _id: r.id,
        eventId: r.event_id || null,
        reportType: 'FOUND',
        location: { label: r.location_label, zone: r.location_zone },
        createdAt: r.created_at,
      })),
    ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return sendSuccess(
      res,
      combined.slice(skip, skip + limit),
      200,
      buildPaginationMeta(page, limit, combined.length)
    );
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminReportStatus(req, res, next) {
  try {
    const sb = getSupabase();
    const type = String(req.params.type || '').toLowerCase();
    const { status, notes } = req.body;

    if (type !== 'lost' && type !== 'found') {
      return next(new AppError(400, 'INVALID_REPORT_TYPE', 'Report type must be lost or found.'));
    }

    const allowed = type === 'lost' ? LOST_STATUSES : FOUND_STATUSES;
    if (!allowed.has(status)) {
      return next(
        new AppError(
          400,
          'INVALID_REPORT_STATUS',
          `Invalid status "${status}" for ${type} report.`
        )
      );
    }

    const table = type === 'lost' ? 'lost_reports' : 'found_reports';

    const { data: existing, error: findErr } = await sb
      .from(table)
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding report for admin status update');

    if (!existing) {
      return next(new AppError(404, 'REPORT_NOT_FOUND', 'Report not found.'));
    }

    const { data: updated, error: updErr } = await sb
      .from(table)
      .update({ status })
      .eq('id', req.params.id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating report status by admin');

    await createUserNotification({
      userId: existing.reporter_id,
      type: 'SYSTEM',
      title: `${type === 'lost' ? 'Lost' : 'Found'} Report Status Updated`,
      message: `An administrator updated "${existing.title}" to status ${status}.${notes ? ` Note: ${notes}` : ''}`,
      linkTo: `/items/${existing.id}?kind=${type}`,
      metadata: { reportId: existing.id, reportType: type.toUpperCase(), status },
    });

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'ADMIN_REPORT_STATUS_UPDATED',
      resourceType: type === 'lost' ? 'LostReport' : 'FoundReport',
      resourceId: existing.id,
      ipAddress: req.ip,
      metadata: { previousStatus: existing.status, status, notes },
    });

    return sendSuccess(res, {
      ...updated,
      _id: updated.id,
      reportType: type.toUpperCase(),
      createdAt: updated.created_at,
    });
  } catch (err) {
    return next(err);
  }
}

export async function listAdminUsers(req, res, next) {
  try {
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.query);
    const q = String(req.query.q || '').trim().toLowerCase();
    const roleFilter = req.query.role ? String(req.query.role).toUpperCase() : '';

    const { data, error } = await sb
      .from('users')
      .select('*')
      .order('created_at', { ascending: false });
    throwIfSupabaseError(error, 'listing admin users');

    const filtered = (data || []).filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (q) {
        const hay = `${u.name || ''} ${u.email || ''} ${u.campus_zone || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const paged = filtered.slice(skip, skip + limit).map((u) => ({
      ...toSafeUser(u),
      _id: u.id,
      status: u.status || 'ACTIVE',
      createdAt: u.created_at,
    }));

    return sendSuccess(res, paged, 200, buildPaginationMeta(page, limit, filtered.length));
  } catch (err) {
    return next(err);
  }
}

export async function updateAdminUserRole(req, res, next) {
  try {
    const sb = getSupabase();
    const { role, status } = req.body;

    if (!role && !status) {
      return next(new AppError(400, 'EMPTY_UPDATE', 'Provide role or status to update.'));
    }

    if (req.params.id === req.user.id && (role === 'USER' || status === 'SUSPENDED')) {
      return next(
        new AppError(400, 'SELF_DEMOTION_BLOCKED', 'Admins cannot demote or suspend their own account.')
      );
    }

    const { data: target, error: findErr } = await sb
      .from('users')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding user for role update');

    if (!target) {
      return next(new AppError(404, 'USER_NOT_FOUND', 'User not found.'));
    }

    const patch = {};
    if (role) patch.role = role;
    if (status) patch.status = status;

    const { data: updated, error: updErr } = await sb
      .from('users')
      .update(patch)
      .eq('id', req.params.id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating user role or status');

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'ADMIN_USER_UPDATED',
      resourceType: 'User',
      resourceId: updated.id,
      ipAddress: req.ip,
      metadata: patch,
    });

    return sendSuccess(res, {
      ...toSafeUser(updated),
      _id: updated.id,
      status: updated.status || 'ACTIVE',
      createdAt: updated.created_at,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAdminReviewQueue(req, res, next) {
  try {
    const sb = getSupabase();
    const [verRes, dupRes, matchRes] = await Promise.all([
      sb
        .from('verifications')
        .select('*')
        .in('verdict', ['NEEDS_HUMAN_REVIEW', 'PENDING_AI_EVALUATION'])
        .order('created_at', { ascending: false })
        .limit(50),
      sb
        .from('duplicate_report_groups')
        .select('*')
        .eq('status', 'SUSPECTED')
        .order('created_at', { ascending: false })
        .limit(20),
      sb
        .from('matches')
        .select('*')
        .eq('status', 'PENDING_REVIEW')
        .order('created_at', { ascending: false })
        .limit(30),
    ]);
    throwIfSupabaseError(verRes.error || dupRes.error || matchRes.error, 'fetching admin review queue');

    const items = [
      ...(verRes.data || []).map((v) => ({
        _id: v.id,
        kind: v.verdict === 'NEEDS_HUMAN_REVIEW' ? 'DISPUTED_CLAIM' : 'MANUAL_VERIFICATION',
        title: `Verification Review (Attempt #${v.attempt_number})`,
        summary: v.dispute_reason || `Match ${v.match_id} awaiting decision`,
        severity: v.verdict === 'NEEDS_HUMAN_REVIEW' ? 'HIGH' : 'MEDIUM',
        status: v.verdict,
        createdAt: v.created_at,
      })),
      ...(matchRes.data || []).map((m) => ({
        _id: m.id,
        kind: 'AMBIGUOUS_MATCH',
        title: `AI Candidate Match (${Math.round((m.scores?.overall || 0) * 100)}% similarity)`,
        summary: (m.explanation && m.explanation[0]) || 'Requires ownership verification',
        severity: (m.ambiguity_group_size || 1) > 1 ? 'MEDIUM' : 'LOW',
        status: m.status,
        createdAt: m.created_at,
      })),
      ...(dupRes.data || []).map((d) => ({
        _id: d.id,
        kind: 'STALE_REPORT',
        title: `Suspected Duplicate ${d.report_type} Reports`,
        summary: `${(d.duplicate_report_ids || []).length + 1} similar reports grouped`,
        severity: 'LOW',
        status: d.status,
        createdAt: d.created_at,
      })),
    ];

    return sendSuccess(res, items);
  } catch (err) {
    return next(err);
  }
}

export async function listAdminMatches(req, res, next) {
  try {
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.query);
    const { data, count, error } = await sb
      .from('matches')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(skip, skip + limit - 1);
    throwIfSupabaseError(error, 'listing admin matches');

    return sendSuccess(res, data || [], 200, buildPaginationMeta(page, limit, count ?? 0));
  } catch (err) {
    return next(err);
  }
}

export async function reviewAdminMatch(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: match, error: findErr } = await sb
      .from('matches')
      .select('*')
      .eq('id', req.params.matchId)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding match for admin review');

    if (!match) {
      return next(new AppError(404, 'MATCH_NOT_FOUND', 'Match not found.'));
    }

    const { decision, notes } = req.body;
    // Admin review of AI match: can dismiss, escalate for review, or clear for human ownership verification.
    // Never bypasses ownership verification!
    const nextStatus =
      decision === 'REJECT'
        ? 'DISMISSED'
        : decision === 'ESCALATE'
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
        decision === 'REJECT'
          ? 'Candidate Match Dismissed by Moderator'
          : 'Match Ready for Ownership Verification',
      message:
        decision === 'REJECT'
          ? `An administrator dismissed a candidate match.${notes ? ` Reason: ${notes}` : ''}`
          : 'An administrator cleared a candidate match for ownership verification. Submit proof to claim.',
      linkTo: decision === 'REJECT' ? '/investigations' : `/verification/${match.id}`,
      metadata: { matchId: match.id, decision },
    });

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: `ADMIN_MATCH_${decision}`,
      resourceType: 'Match',
      resourceId: match.id,
      ipAddress: req.ip,
      metadata: { notes },
    });

    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
}

export async function resolveAdminReview(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: verification, error: findErr } = await sb
      .from('verifications')
      .select('*')
      .eq('id', req.params.reviewId)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding verification review');

    if (!verification) {
      return next(new AppError(404, 'REVIEW_NOT_FOUND', 'Review item not found.'));
    }

    const { decision, notes } = req.body;
    const nextVerdict =
      decision === 'APPROVE'
        ? 'VERIFIED'
        : decision === 'REJECT'
          ? 'REJECTED'
          : 'NEEDS_HUMAN_REVIEW';

    const { data: updated, error: updErr } = await sb
      .from('verifications')
      .update({
        verdict: nextVerdict,
        reviewed_by: 'ADMIN',
        admin_notes: notes || '',
      })
      .eq('id', req.params.reviewId)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'resolving verification review');

    if (decision === 'APPROVE' || decision === 'REJECT') {
      await sb
        .from('matches')
        .update({ status: decision === 'APPROVE' ? 'VERIFIED' : 'REJECTED' })
        .eq('id', verification.match_id);

      await createUserNotification({
        userId: verification.claimant_user_id,
        type: 'VERIFICATION_RESULT',
        title:
          decision === 'APPROVE'
            ? 'Ownership Verification Approved'
            : 'Ownership Verification Rejected',
        message:
          decision === 'APPROVE'
            ? `Your ownership verification was approved by an administrator. Proceed to Safe Return Handoff.${notes ? ` Note: ${notes}` : ''}`
            : `Your ownership verification was rejected by an administrator.${notes ? ` Reason: ${notes}` : ''}`,
        linkTo: decision === 'APPROVE' ? '/recovery' : '/investigations',
        metadata: { verificationId: updated.id, matchId: verification.match_id, decision },
      });
    }

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: `ADMIN_REVIEW_${decision}`,
      resourceType: 'Verification',
      resourceId: updated.id,
      ipAddress: req.ip,
      metadata: { notes },
    });

    return sendSuccess(res, {
      _id: updated.id,
      kind: 'DISPUTED_CLAIM',
      title: `Verification Review (Attempt #${updated.attempt_number})`,
      summary: updated.admin_notes || `Resolved by admin (${decision})`,
      severity: 'HIGH',
      status: updated.verdict,
      createdAt: updated.created_at,
    });
  } catch (err) {
    return next(err);
  }
}

export async function listAdminReturns(req, res, next) {
  try {
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.query);
    const statusFilter = req.query.status ? String(req.query.status).toUpperCase() : '';

    const { data, error } = await sb
      .from('recoveries')
      .select('*')
      .order('created_at', { ascending: false });
    throwIfSupabaseError(error, 'listing admin returns');

    const filtered = (data || []).filter((r) => !statusFilter || r.status === statusFilter);
    const paged = filtered.slice(skip, skip + limit).map((r) => ({
      ...r,
      _id: r.id,
      handoffMethod: r.handoff_method,
      preferredLocation: r.suggested_locations?.[0] || 'Campus Desk',
      scheduledStart: r.scheduled_window?.start || null,
      completedAt: r.completed_at,
      createdAt: r.created_at,
    }));

    return sendSuccess(res, paged, 200, buildPaginationMeta(page, limit, filtered.length));
  } catch (err) {
    return next(err);
  }
}

export async function getAdminEventActivity(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: event, error: eventErr } = await sb
      .from('events')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(eventErr, 'finding event for activity report');

    if (!event) {
      return next(new AppError(404, 'EVENT_NOT_FOUND', 'Event not found.'));
    }

    const [lostRes, foundRes, matchesRes, locationsRes] = await Promise.all([
      sb
        .from('lost_reports')
        .select('*')
        .eq('event_id', event.id)
        .order('created_at', { ascending: false }),
      sb
        .from('found_reports')
        .select('*')
        .eq('event_id', event.id)
        .order('created_at', { ascending: false }),
      sb.from('matches').select('*').order('created_at', { ascending: false }),
      sb
        .from('event_locations')
        .select('*')
        .eq('event_id', event.id)
        .order('name', { ascending: true }),
    ]);
    throwIfSupabaseError(
      lostRes.error || foundRes.error || matchesRes.error || locationsRes.error,
      'fetching event activity'
    );

    const lostRows = lostRes.data || [];
    const foundRows = foundRes.data || [];
    const lostIds = new Set(lostRows.map((r) => r.id));
    const foundIds = new Set(foundRows.map((r) => r.id));
    const eventMatches = (matchesRes.data || []).filter(
      (m) => lostIds.has(m.lost_report_id) || foundIds.has(m.found_report_id)
    );

    return sendSuccess(res, {
      event: {
        ...event,
        _id: event.id,
        startTime: event.start_time,
        endTime: event.end_time,
      },
      summary: {
        lostCount: lostRows.length,
        foundCount: foundRows.length,
        matchCount: eventMatches.length,
        verifiedMatchCount: eventMatches.filter((m) =>
          ['VERIFIED', 'COMPLETED'].includes(m.status)
        ).length,
        handoffDeskCount: (locationsRes.data || []).length,
      },
      lostReports: lostRows.map((r) => ({ ...r, _id: r.id, createdAt: r.created_at })),
      foundReports: foundRows.map((r) => ({ ...r, _id: r.id, createdAt: r.created_at })),
      matches: eventMatches,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAuditLogs(req, res, next) {
  try {
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.query);

    const { data: logs, count, error } = await sb
      .from('audit_logs')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(skip, skip + limit - 1);
    throwIfSupabaseError(error, 'fetching audit logs');

    return sendSuccess(
      res,
      (logs || []).map((l) => ({
        _id: l.id,
        actorId: l.actor_id,
        actorRole: l.actor_role,
        action: l.action,
        resourceType: l.resource_type,
        resourceId: l.resource_id,
        outcome: l.outcome,
        createdAt: l.created_at,
      })),
      200,
      buildPaginationMeta(page, limit, count ?? 0)
    );
  } catch (err) {
    return next(err);
  }
}
