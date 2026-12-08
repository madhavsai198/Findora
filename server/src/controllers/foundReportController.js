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

function assertFoundReportAccess(report, user) {
  const isReporter = report.reporter_id === user.id;
  const isAdmin = user.role === 'ADMIN';
  if (!isReporter && !isAdmin) {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to access or modify this found report.');
  }
}

function serializeFoundReport(row, { includeReporterMetadata = true, eventMap = null } = {}) {
  const publicImages = (row.images || []).filter(
    (img) => includeReporterMetadata || img.visibility !== 'VERIFIED_ONLY'
  );
  const eventSummary = row.event_id && eventMap ? eventMap.get(row.event_id) || null : null;

  return {
    _id: row.id,
    campusId: row.campus_id || null,
    reportType: 'FOUND',
    ...(includeReporterMetadata ? { reporterId: row.reporter_id } : {}),
    eventId: row.event_id || null,
    scope: row.event_id ? 'EVENT' : 'CAMPUS_WIDE',
    eventSummary,
    title: row.title,
    category: row.category,
    brand: row.brand,
    primaryColor: row.primary_color,
    description: row.description,
    additionalObservations: row.additional_observations,
    images: publicImages,
    location: {
      label: row.location_label,
      zone: row.location_zone || '',
    },
    eventTimeStart: row.found_at,
    custodyType: row.custody_type,
    custodyLocation: row.custody_location,
    ...(includeReporterMetadata
      ? { hasFinderPrivateClue: Boolean(row.finder_private_clue) }
      : {}),
    availableForFutureMatching: row.available_for_future_matching,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createFoundReport(req, res, next) {
  try {
    const sb = getSupabase();
    const {
      title,
      category,
      brand,
      primaryColor,
      description,
      additionalObservations,
      foundLocation,
      campusZone,
      eventTimeStart,
      custodyType,
      custodyLocation,
      finderPrivateClue,
      eventId,
      eventLocationId,
    } = req.body;

    const eventSummary = await validateOptionalEvent(eventId);
    const campus = await resolveActiveCampus();

    const { data: recentSame } = await sb
      .from('found_reports')
      .select('id, created_at')
      .eq('reporter_id', req.user.id)
      .eq('title', title)
      .eq('category', category)
      .eq('location_label', foundLocation)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recentSame && Date.now() - new Date(recentSame.created_at).getTime() < 15000) {
      return next(
        new AppError(
          409,
          'DUPLICATE_SUBMISSION',
          'A duplicate found report was just submitted. Please check My Reports.'
        )
      );
    }

    const uploadedImages = await storeUploadedImages(req.files, {
      folder: 'found-reports',
      visibility: 'PUBLIC_THUMB',
    });

    const { data: report, error } = await sb
      .from('found_reports')
      .insert({
        campus_id: campus.id || null,
        reporter_id: req.user.id,
        title,
        category,
        brand: brand || '',
        primary_color: primaryColor || '',
        description,
        additional_observations: additionalObservations || '',
        images: uploadedImages,
        location_label: foundLocation,
        location_zone: campusZone || '',
        event_id: eventSummary ? eventSummary.id : null,
        event_location_id: eventLocationId || null,
        found_at: new Date(eventTimeStart).toISOString(),
        custody_type: custodyType || 'WITH_FINDER',
        custody_location: custodyLocation || '',
        finder_private_clue: finderPrivateClue || '',
        available_for_future_matching: true,
        status: 'OPEN',
      })
      .select('*')
      .single();
    throwIfSupabaseError(error, 'creating found report');

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'FOUND_REPORT_CREATED',
      resourceType: 'FoundReport',
      resourceId: report.id,
      ipAddress: req.ip,
      metadata: { scope: report.event_id ? 'EVENT' : 'CAMPUS_WIDE' },
    });

    await createUserNotification({
      userId: req.user.id,
      type: 'SYSTEM',
      title: 'Found Report Submitted',
      message: `Thank you! Your found report for "${report.title}" was saved and checked against open lost items.`,
      linkTo: `/items/${report.id}?kind=found`,
      metadata: { reportId: report.id },
    });

    const aiOutcome = await investigateReportWithAi({ report, reportType: 'FOUND' });
    const { data: refreshedReport } = await sb
      .from('found_reports')
      .select('*')
      .eq('id', report.id)
      .maybeSingle();

    const eventMap = eventSummary ? new Map([[eventSummary.id, eventSummary]]) : new Map();
    return sendSuccess(
      res,
      {
        report: serializeFoundReport(refreshedReport || report, {
          includeReporterMetadata: true,
          eventMap,
        }),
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

export async function listMyFoundReports(req, res, next) {
  try {
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.query);

    let query = sb
      .from('found_reports')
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
    throwIfSupabaseError(error, 'listing found reports');

    const filtered = applyReportFilters(reports || [], req.query, 'found_at');
    const hasClientFilter = Boolean(
      req.query.q || req.query.color || req.query.brand || req.query.location || req.query.fromDate || req.query.toDate
    );

    const eventMap = await fetchEventMapByIds(filtered.map((r) => r.event_id));
    return sendSuccess(
      res,
      filtered.map((r) => serializeFoundReport(r, { includeReporterMetadata: true, eventMap })),
      200,
      buildPaginationMeta(page, limit, hasClientFilter ? filtered.length : (count ?? 0))
    );
  } catch (err) {
    return next(err);
  }
}

export async function browseFoundReports(req, res, next) {
  try {
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.query);

    let query = sb
      .from('found_reports')
      .select('*', { count: 'exact' })
      .in('status', ['OPEN', 'MATCH_FOUND', 'VERIFYING'])
      .eq('available_for_future_matching', true);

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
      .order('found_at', { ascending: false })
      .range(skip, skip + limit - 1);
    throwIfSupabaseError(error, 'browsing found reports');

    const filtered = applyReportFilters(reports || [], req.query, 'found_at');
    const hasClientFilter = Boolean(
      req.query.q || req.query.color || req.query.brand || req.query.location || req.query.fromDate || req.query.toDate
    );

    const eventMap = await fetchEventMapByIds(filtered.map((r) => r.event_id));
    return sendSuccess(
      res,
      filtered.map((r) => serializeFoundReport(r, { includeReporterMetadata: false, eventMap })),
      200,
      buildPaginationMeta(page, limit, hasClientFilter ? filtered.length : (count ?? 0))
    );
  } catch (err) {
    return next(err);
  }
}

export async function getFoundReportById(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: report, error } = await sb
      .from('found_reports')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(error, 'fetching found report');

    if (!report) {
      return next(new AppError(404, 'FOUND_REPORT_NOT_FOUND', 'Found report not found.'));
    }

    assertFoundReportAccess(report, req.user);
    const eventMap = await fetchEventMapByIds([report.event_id]);
    return sendSuccess(
      res,
      serializeFoundReport(report, { includeReporterMetadata: true, eventMap })
    );
  } catch (err) {
    return next(err);
  }
}

export async function updateFoundReport(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: report, error: findErr } = await sb
      .from('found_reports')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding found report to update');

    if (!report) {
      return next(new AppError(404, 'FOUND_REPORT_NOT_FOUND', 'Found report not found.'));
    }

    assertFoundReportAccess(report, req.user);

    const updates = {};
    if (req.body.title !== undefined) updates.title = req.body.title;
    if (req.body.category !== undefined) updates.category = req.body.category;
    if (req.body.brand !== undefined) updates.brand = req.body.brand;
    if (req.body.primaryColor !== undefined) updates.primary_color = req.body.primaryColor;
    if (req.body.description !== undefined) updates.description = req.body.description;
    if (req.body.additionalObservations !== undefined)
      updates.additional_observations = req.body.additionalObservations;
    if (req.body.foundLocation !== undefined) updates.location_label = req.body.foundLocation;
    if (req.body.campusZone !== undefined) updates.location_zone = req.body.campusZone;
    if (req.body.eventId !== undefined) {
      const eventSummary = await validateOptionalEvent(req.body.eventId, { requireActive: false });
      updates.event_id = eventSummary ? eventSummary.id : null;
    }
    if (req.body.eventTimeStart !== undefined)
      updates.found_at = new Date(req.body.eventTimeStart).toISOString();
    if (req.body.custodyType !== undefined) updates.custody_type = req.body.custodyType;
    if (req.body.custodyLocation !== undefined) updates.custody_location = req.body.custodyLocation;
    if (req.body.finderPrivateClue !== undefined)
      updates.finder_private_clue = req.body.finderPrivateClue;

    if (req.files && req.files.length > 0) {
      const newImages = await storeUploadedImages(req.files, {
        folder: 'found-reports',
        visibility: 'PUBLIC_THUMB',
      });
      updates.images = [...(report.images || []), ...newImages];
    }

    const { data: updated, error: updErr } = await sb
      .from('found_reports')
      .update(updates)
      .eq('id', req.params.id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating found report');

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'FOUND_REPORT_UPDATED',
      resourceType: 'FoundReport',
      resourceId: updated.id,
      ipAddress: req.ip,
    });

    const eventMap = await fetchEventMapByIds([updated.event_id]);
    return sendSuccess(
      res,
      serializeFoundReport(updated, { includeReporterMetadata: true, eventMap })
    );
  } catch (err) {
    return next(err);
  }
}

export async function withdrawFoundReport(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: report, error: findErr } = await sb
      .from('found_reports')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding found report to withdraw');

    if (!report) {
      return next(new AppError(404, 'FOUND_REPORT_NOT_FOUND', 'Found report not found.'));
    }

    assertFoundReportAccess(report, req.user);

    if (report.status === 'RESOLVED' || report.status === 'RECOVERY_IN_PROGRESS') {
      return next(
        new AppError(
          409,
          'CANNOT_WITHDRAW_ACTIVE_CLAIM',
          'Cannot withdraw a found report that is already in recovery or resolved.'
        )
      );
    }

    const { data: updated, error: updErr } = await sb
      .from('found_reports')
      .update({ status: 'WITHDRAWN', available_for_future_matching: false })
      .eq('id', req.params.id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'withdrawing found report');

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'FOUND_REPORT_WITHDRAWN',
      resourceType: 'FoundReport',
      resourceId: updated.id,
      ipAddress: req.ip,
    });

    const eventMap = await fetchEventMapByIds([updated.event_id]);
    return sendSuccess(
      res,
      serializeFoundReport(updated, { includeReporterMetadata: true, eventMap })
    );
  } catch (err) {
    return next(err);
  }
}

export async function deleteFoundReport(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: report, error: findErr } = await sb
      .from('found_reports')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding found report to delete');

    if (!report) {
      return next(new AppError(404, 'FOUND_REPORT_NOT_FOUND', 'Found report not found.'));
    }

    assertFoundReportAccess(report, req.user);

    if (report.status === 'RESOLVED' || report.status === 'RECOVERY_IN_PROGRESS') {
      return next(
        new AppError(
          409,
          'CANNOT_DELETE_ACTIVE_CLAIM',
          'Cannot delete a found report that is in recovery or resolved.'
        )
      );
    }

    const { error: delErr } = await sb.from('found_reports').delete().eq('id', req.params.id);
    throwIfSupabaseError(delErr, 'deleting found report');

    await deleteStoredImages(report.images);

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'FOUND_REPORT_DELETED',
      resourceType: 'FoundReport',
      resourceId: req.params.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, { deleted: true, id: req.params.id });
  } catch (err) {
    return next(err);
  }
}

export async function retryFoundReportAi(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: report, error: findErr } = await sb
      .from('found_reports')
      .select('*')
      .eq('id', req.params.id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding found report for AI retry');

    if (!report) {
      return next(new AppError(404, 'FOUND_REPORT_NOT_FOUND', 'Found report not found.'));
    }

    assertFoundReportAccess(report, req.user);
    const aiOutcome = await investigateReportWithAi({ report, reportType: 'FOUND' });
    const { data: refreshed } = await sb
      .from('found_reports')
      .select('*')
      .eq('id', report.id)
      .maybeSingle();
    const eventMap = await fetchEventMapByIds([report.event_id]);

    return sendSuccess(res, {
      report: serializeFoundReport(refreshed || report, {
        includeReporterMetadata: true,
        eventMap,
      }),
      ...aiOutcome,
    });
  } catch (err) {
    return next(err);
  }
}
