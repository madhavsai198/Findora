import { getSupabase } from '../config/db.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js';
import { deleteStoredImages, storeUploadedImages } from '../services/storageService.js';
import { recordAuditLog } from '../services/auditService.js';
import { createUserNotification } from '../services/notificationService.js';
import { investigateReportWithAi } from '../services/aiInvestigationService.js';
import { applyReportFilters } from '../utils/reportFilters.js';
import {
  fetchEventMapByIds,
  resolveActiveCampus,
  validateOptionalEvent,
} from '../services/campusService.js';
import { throwIfSupabaseError } from '../utils/supabaseErrors.js';

function assertLostReportAccess(report, user) {
  const isOwner = report.reporter_id === user.id;
  const isAdmin = user.role === 'ADMIN';
  if (!isOwner && !isAdmin) {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to access this lost report.');
  }
}

function serializeLostReport(row, eventMap = null) {
  const eventSummary = row.event_id && eventMap ? eventMap.get(row.event_id) || null : null;
  return {
    _id: row.id,
    campusId: row.campus_id || null,
    reportType: 'LOST',
    reporterId: row.reporter_id,
    belongingId: row.belonging_id || null,
    eventId: row.event_id || null,
    scope: row.event_id ? 'EVENT' : 'CAMPUS_WIDE',
    eventSummary,
    title: row.title,
    category: row.category,
    brand: row.brand,
    primaryColor: row.primary_color,
    description: row.description,
    distinctiveFeatures: row.distinctive_features,
    images: row.images || [],
    location: {
      label: row.location_label,
      zone: row.location_zone || '',
    },
    eventTimeStart: row.lost_at_start,
    eventTimeEnd: row.lost_at_end,
    hasPrivateProofNote: Boolean(row.private_proof_note),
    status: row.status,
    investigationStatus: row.investigation_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createLostReport(req, res, next) {
  try {
    const sb = getSupabase();
    const {
      belongingId,
      title,
      category,
      brand,
      primaryColor,
      description,
      distinctiveFeatures,
      lastSeenLocation,
      campusZone,
      eventTimeStart,
      eventTimeEnd,
      privateProofNote,
      eventId,
      eventLocationId,
    } = req.body;

    let linkedBelonging = null;
    if (belongingId) {
      const { data: bel, error: belErr } = await sb
        .from('belongings')
        .select('id, owner_id')
        .eq('id', belongingId)
        .maybeSingle();
      throwIfSupabaseError(belErr, 'checking linked belonging');

      if (!bel) {
        return next(new AppError(404, 'BELONGING_NOT_FOUND', 'Linked belonging not found.'));
      }
      if (bel.owner_id !== req.user.id && req.user.role !== 'ADMIN') {
        return next(new AppError(403, 'FORBIDDEN', 'Cannot link another user’s belonging.'));
      }
      linkedBelonging = bel;
    }

    const eventSummary = await validateOptionalEvent(eventId);
    const campus = await resolveActiveCampus();

    // Prevent accidental rapid duplicate submissions
    const { data: recentSame } = await sb
      .from('lost_reports')
      .select('id, created_at')
      .eq('reporter_id', req.user.id)
      .eq('title', title)
      .eq('category', category)
      .eq('location_label', lastSeenLocation)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recentSame && Date.now() - new Date(recentSame.created_at).getTime() < 15000) {
      return next(
        new AppError(
          409,
          'DUPLICATE_SUBMISSION',
          'A duplicate lost report was just submitted. Please check My Reports.'
        )
      );
    }

    const uploadedImages = await storeUploadedImages(req.files, {
      folder: 'lost-reports',
      visibility: 'PUBLIC_THUMB',
    });

    const { data: report, error } = await sb
      .from('lost_reports')
      .insert({
        campus_id: campus.id || null,
        reporter_id: req.user.id,
        belonging_id: linkedBelonging ? linkedBelonging.id : null,
        title,
        category,
        brand: brand || '',
        primary_color: primaryColor,
        description,
        distinctive_features: distinctiveFeatures,
        images: uploadedImages,
        location_label: lastSeenLocation,
        location_zone: campusZone || '',
        event_id: eventSummary ? eventSummary.id : null,
        event_location_id: eventLocationId || null,
        lost_at_start: new Date(eventTimeStart).toISOString(),
        lost_at_end: eventTimeEnd ? new Date(eventTimeEnd).toISOString() : null,
        private_proof_note: privateProofNote || '',
      })
      .select('*')
      .single();
    throwIfSupabaseError(error, 'creating lost report');

    if (linkedBelonging) {
      const { error: linkErr } = await sb
        .from('belongings')
        .update({ status: 'LOST_ACTIVE', active_lost_report_id: report.id })
        .eq('id', linkedBelonging.id);
      throwIfSupabaseError(linkErr, 'updating linked belonging status');
    }

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'LOST_REPORT_CREATED',
      resourceType: 'LostReport',
      resourceId: report.id,
      ipAddress: req.ip,
      metadata: { scope: report.event_id ? 'EVENT' : 'CAMPUS_WIDE' },
    });

    await createUserNotification({
      userId: req.user.id,
      type: 'SYSTEM',
      title: 'Lost Report Submitted',
      message: `Your lost report for "${report.title}" was saved and queued for AI investigation.`,
      linkTo: `/items/${report.id}?kind=lost`,
      metadata: { reportId: report.id },
    });

    const aiOutcome = await investigateReportWithAi({ report, reportType: 'LOST' });
    const { data: refreshedReport } = await sb
      .from('lost_reports')
      .select('*')
      .eq('id', report.id)
      .maybeSingle();

    const eventMap = eventSummary ? new Map([[eventSummary.id, eventSummary]]) : new Map();
    return sendSuccess(
      res,
      {
        report: serializeLostReport(refreshedReport || report, eventMap),
        aiStatus: aiOutcome.aiStatus,
        analysis: aiOutcome.analysis,
        matchedCount: aiOutcome.matchedCount,
        degradedMode: aiOutcome.degradedMode,
        aiError: aiOutcome.aiError,
      },
      201
    );
  } catch (err) {
    return next(err);
  }
}

export async function listMyLostReports(req, res, next) {
  try {
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.query);

    let query = sb
      .from('lost_reports')
      .select('*', { count: 'exact' })
      .eq('reporter_id', req.user.id);

    if (req.query.status) {
      query = query.eq('status', String(req.query.status));
    }
    if (req.query.category) {
      query = query.eq('category', String(req.query.category));
    }
    if (req.query.scope === 'CAMPUS_WIDE' || req.query.eventId === 'campus-wide') {
      query = query.is('event_id', null);
    } else if (typeof req.query.eventId === 'string' && req.query.eventId) {
      query = query.eq('event_id', req.query.eventId);
    }

    const { data: reports, count, error } = await query
      .order('created_at', { ascending: false })
      .range(skip, skip + limit - 1);
    throwIfSupabaseError(error, 'listing lost reports');

    const filtered = applyReportFilters(reports || [], req.query, 'lost_at_start');
    const hasClientFilter = Boolean(
      req.query.q || req.query.color || req.query.brand || req.query.location || req.query.fromDate || req.query.toDate
    );

    const eventMap = await fetchEventMapByIds(filtered.map((r) => r.event_id));
    return sendSuccess(
      res,
      filtered.map((r) => serializeLostReport(r, eventMap)),
      200,
      buildPaginationMeta(page, limit, hasClientFilter ? filtered.length : (count ?? 0))
    );
  } catch (err) {
    return next(err);
  }
}

export async function browseLostReports(req, res, next) {
  try {
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.query);

    let query = sb
      .from('lost_reports')
      .select('*', { count: 'exact' })
      .in('status', ['OPEN', 'MATCH_FOUND', 'VERIFYING']);

    if (req.query.status) {
      query = query.eq('status', String(req.query.status));
    }
    if (req.query.category) {
      query = query.eq('category', String(req.query.category));
    }
    if (req.query.scope === 'CAMPUS_WIDE' || req.query.eventId === 'campus-wide') {
      query = query.is('event_id', null);
    } else if (typeof req.query.eventId === 'string' && req.query.eventId) {
      query = query.eq('event_id', req.query.eventId);
    }

    const { data: reports, count, error } = await query
      .order('lost_at_start', { ascending: false })
      .range(skip, skip + limit - 1);
    throwIfSupabaseError(error, 'browsing lost reports');

    const filtered = applyReportFilters(reports || [], req.query, 'lost_at_start');
    const hasClientFilter = Boolean(
      req.query.q || req.query.color || req.query.brand || req.query.location || req.query.fromDate || req.query.toDate
    );

    const eventMap = await fetchEventMapByIds(filtered.map((r) => r.event_id));
    const sanitized = filtered.map((r) => {
      const dto = serializeLostReport(r, eventMap);
      delete dto.hasPrivateProofNote;
      delete dto.reporterId;
      return dto;
    });

    return sendSuccess(
      res,
      sanitized,
      200,
      buildPaginationMeta(page, limit, hasClientFilter ? sanitized.length : (count ?? 0))
    );
  } catch (err) {
    return next(err);
  }
}

export async function getLostReportById(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: report, error } = await sb
      .from('lost_reports')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(error, 'fetching lost report');

    if (!report) {
      return next(new AppError(404, 'LOST_REPORT_NOT_FOUND', 'Lost report not found.'));
    }

    assertLostReportAccess(report, req.user);
    const eventMap = await fetchEventMapByIds([report.event_id]);
    return sendSuccess(res, serializeLostReport(report, eventMap));
  } catch (err) {
    return next(err);
  }
}

export async function updateLostReport(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: report, error: findErr } = await sb
      .from('lost_reports')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding lost report to update');

    if (!report) {
      return next(new AppError(404, 'LOST_REPORT_NOT_FOUND', 'Lost report not found.'));
    }

    assertLostReportAccess(report, req.user);

    const updates = {};
    if (req.body.title !== undefined) updates.title = req.body.title;
    if (req.body.category !== undefined) updates.category = req.body.category;
    if (req.body.brand !== undefined) updates.brand = req.body.brand;
    if (req.body.primaryColor !== undefined) updates.primary_color = req.body.primaryColor;
    if (req.body.description !== undefined) updates.description = req.body.description;
    if (req.body.distinctiveFeatures !== undefined)
      updates.distinctive_features = req.body.distinctiveFeatures;
    if (req.body.lastSeenLocation !== undefined) updates.location_label = req.body.lastSeenLocation;
    if (req.body.campusZone !== undefined) updates.location_zone = req.body.campusZone;
    if (req.body.eventId !== undefined) {
      const eventSummary = await validateOptionalEvent(req.body.eventId, { requireActive: false });
      updates.event_id = eventSummary ? eventSummary.id : null;
    }
    if (req.body.eventTimeStart !== undefined)
      updates.lost_at_start = new Date(req.body.eventTimeStart).toISOString();
    if (req.body.eventTimeEnd !== undefined)
      updates.lost_at_end = req.body.eventTimeEnd
        ? new Date(req.body.eventTimeEnd).toISOString()
        : null;
    if (req.body.privateProofNote !== undefined)
      updates.private_proof_note = req.body.privateProofNote;

    if (req.files && req.files.length > 0) {
      const newImages = await storeUploadedImages(req.files, {
        folder: 'lost-reports',
        visibility: 'PUBLIC_THUMB',
      });
      updates.images = [...(report.images || []), ...newImages];
    }

    const { data: updated, error: updErr } = await sb
      .from('lost_reports')
      .update(updates)
      .eq('id', req.params.id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating lost report');

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'LOST_REPORT_UPDATED',
      resourceType: 'LostReport',
      resourceId: updated.id,
      ipAddress: req.ip,
    });

    const eventMap = await fetchEventMapByIds([updated.event_id]);
    return sendSuccess(res, serializeLostReport(updated, eventMap));
  } catch (err) {
    return next(err);
  }
}

export async function cancelLostReport(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: report, error: findErr } = await sb
      .from('lost_reports')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding lost report to cancel');

    if (!report) {
      return next(new AppError(404, 'LOST_REPORT_NOT_FOUND', 'Lost report not found.'));
    }

    assertLostReportAccess(report, req.user);

    const { data: updated, error: updErr } = await sb
      .from('lost_reports')
      .update({ status: 'CANCELLED', investigation_status: 'CANCELLED' })
      .eq('id', req.params.id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'cancelling lost report');

    if (report.belonging_id) {
      await sb
        .from('belongings')
        .update({ status: 'REGISTERED_SAFE', active_lost_report_id: null })
        .eq('id', report.belonging_id);
    }

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'LOST_REPORT_CANCELLED',
      resourceType: 'LostReport',
      resourceId: updated.id,
      ipAddress: req.ip,
    });

    const eventMap = await fetchEventMapByIds([updated.event_id]);
    return sendSuccess(res, serializeLostReport(updated, eventMap));
  } catch (err) {
    return next(err);
  }
}

export async function deleteLostReport(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: report, error: findErr } = await sb
      .from('lost_reports')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding lost report to delete');

    if (!report) {
      return next(new AppError(404, 'LOST_REPORT_NOT_FOUND', 'Lost report not found.'));
    }

    assertLostReportAccess(report, req.user);

    if (report.status === 'RESOLVED' || report.status === 'RECOVERY_IN_PROGRESS') {
      return next(
        new AppError(
          409,
          'CANNOT_DELETE_ACTIVE_RECOVERY',
          'Cannot delete a lost report that is in recovery or resolved.'
        )
      );
    }

    if (report.belonging_id) {
      await sb
        .from('belongings')
        .update({ status: 'REGISTERED_SAFE', active_lost_report_id: null })
        .eq('id', report.belonging_id);
    }

    const { error: delErr } = await sb.from('lost_reports').delete().eq('id', req.params.id);
    throwIfSupabaseError(delErr, 'deleting lost report');

    await deleteStoredImages(report.images);

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'LOST_REPORT_DELETED',
      resourceType: 'LostReport',
      resourceId: req.params.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, { deleted: true, id: req.params.id });
  } catch (err) {
    return next(err);
  }
}

export async function retryLostReportAi(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: report, error: findErr } = await sb
      .from('lost_reports')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding lost report for AI retry');

    if (!report) {
      return next(new AppError(404, 'LOST_REPORT_NOT_FOUND', 'Lost report not found.'));
    }

    assertLostReportAccess(report, req.user);
    const aiOutcome = await investigateReportWithAi({ report, reportType: 'LOST' });
    const { data: refreshed } = await sb
      .from('lost_reports')
      .select('*')
      .eq('id', report.id)
      .maybeSingle();
    const eventMap = await fetchEventMapByIds([report.event_id]);

    return sendSuccess(res, {
      report: serializeLostReport(refreshed || report, eventMap),
      ...aiOutcome,
    });
  } catch (err) {
    return next(err);
  }
}
