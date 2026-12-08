import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { fetchEventMapByIds, resolveActiveCampus, validateOptionalEvent } from '@/lib/server/campus';
import { extractValidatedFilesFromFormData, storeUploadedImages } from '@/lib/server/storage';
import { recordAuditLog } from '@/lib/server/audit';
import { createUserNotification } from '@/lib/server/notifications';
import { investigateReportWithAi } from '@/lib/server/ai/investigator';
import { applyReportFilters } from '@/lib/server/filters';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import {
  buildPaginationMeta,
  getClientIp,
  handleRouteError,
  parsePagination,
  sendSuccess,
} from '@/lib/server/http';
import { createLostReportSchema, formDataToObject } from '@/lib/server/validators';

import { serializeLostReport } from '@/lib/server/serializers';

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.nextUrl.searchParams);
    const sp = req.nextUrl.searchParams;

    let query = sb.from('lost_reports').select('*').order('created_at', { ascending: false });
    if (user.role !== 'ADMIN' || sp.get('mineOnly') === 'true') {
      query = query.eq('reporter_id', user.id);
    }
    if (sp.get('status')) query = query.eq('status', sp.get('status')!);
    if (sp.get('category')) query = query.eq('category', sp.get('category')!);
    if (sp.get('scope') === 'CAMPUS_WIDE') query = query.is('event_id', null);
    if (sp.get('eventId')) query = query.eq('event_id', sp.get('eventId')!);

    const { data, error } = await query;
    throwIfSupabaseError(error, 'listing lost reports');

    let rows = data || [];
    if (sp.get('scope') === 'EVENT') {
      rows = rows.filter((r: Record<string, any>) => Boolean(r.event_id));
    }
    rows = applyReportFilters(rows, sp, 'lost_at_start');

    const paged = rows.slice(skip, skip + limit);
    const eventMap = await fetchEventMapByIds(paged.map((i: Record<string, any>) => i.event_id));
    return sendSuccess(
      paged.map((i: Record<string, any>) => serializeLostReport(i, eventMap)),
      200,
      buildPaginationMeta(page, limit, rows.length)
    );
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);
    const sb = getSupabase();
    const contentType = req.headers.get('content-type') || '';

    let rawFields: Record<string, unknown>;
    let validatedFiles: Awaited<ReturnType<typeof extractValidatedFilesFromFormData>> = [];
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      validatedFiles = await extractValidatedFilesFromFormData(formData);
      rawFields = formDataToObject(formData);
    } else {
      rawFields = await req.json();
    }

    const body = createLostReportSchema.parse(rawFields);

    let linkedBelonging: { id: string; owner_id: string } | null = null;
    if (body.belongingId) {
      const { data: bel, error: belErr } = await sb
        .from('belongings')
        .select('id, owner_id')
        .eq('id', body.belongingId)
        .maybeSingle();
      throwIfSupabaseError(belErr, 'checking linked belonging');
      if (!bel) throw new AppError(404, 'BELONGING_NOT_FOUND', 'Linked belonging not found.');
      if (bel.owner_id !== user.id && user.role !== 'ADMIN') {
        throw new AppError(403, 'FORBIDDEN', 'Cannot link another user’s belonging.');
      }
      linkedBelonging = bel;
    }

    const eventSummary = await validateOptionalEvent(body.eventId);
    const campus = await resolveActiveCampus();

    const { data: recentSame } = await sb
      .from('lost_reports')
      .select('id, created_at')
      .eq('reporter_id', user.id)
      .eq('title', body.title)
      .eq('category', body.category)
      .eq('location_label', body.lastSeenLocation)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recentSame && Date.now() - new Date(recentSame.created_at).getTime() < 15000) {
      throw new AppError(
        409,
        'DUPLICATE_SUBMISSION',
        'A duplicate lost report was just submitted. Please check My Reports.'
      );
    }

    const uploadedImages = await storeUploadedImages(validatedFiles, {
      folder: 'lost-reports',
      visibility: 'PUBLIC_THUMB',
    });

    const { data: report, error } = await sb
      .from('lost_reports')
      .insert({
        campus_id: campus.id || null,
        reporter_id: user.id,
        belonging_id: linkedBelonging ? linkedBelonging.id : null,
        title: body.title,
        category: body.category,
        brand: body.brand,
        primary_color: body.primaryColor,
        description: body.description,
        distinctive_features: body.distinctiveFeatures,
        images: uploadedImages,
        location_label: body.lastSeenLocation,
        location_zone: body.campusZone,
        event_id: eventSummary ? eventSummary.id : null,
        event_location_id: body.eventLocationId || null,
        lost_at_start: body.eventTimeStart.toISOString(),
        lost_at_end: body.eventTimeEnd ? body.eventTimeEnd.toISOString() : null,
        private_proof_note: body.privateProofNote,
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
      actorId: user.id,
      actorRole: user.role,
      action: 'LOST_REPORT_CREATED',
      resourceType: 'LostReport',
      resourceId: report.id,
      ipAddress: getClientIp(req),
      metadata: { scope: report.event_id ? 'EVENT' : 'CAMPUS_WIDE' },
    });

    await createUserNotification({
      userId: user.id,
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
    return handleRouteError(err);
  }
}
