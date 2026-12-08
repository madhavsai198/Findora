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
import { createFoundReportSchema, formDataToObject } from '@/lib/server/validators';

import { serializeFoundReport } from '@/lib/server/serializers';

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);
    const sb = getSupabase();
    const sp = req.nextUrl.searchParams;
    const { page, limit, skip } = parsePagination(sp);

    let query = sb.from('found_reports').select('*').order('created_at', { ascending: false });
    if (user.role !== 'ADMIN' || sp.get('mineOnly') === 'true') {
      query = query.eq('reporter_id', user.id);
    }
    if (sp.get('status')) query = query.eq('status', sp.get('status')!);
    if (sp.get('category')) query = query.eq('category', sp.get('category')!);
    if (sp.get('scope') === 'CAMPUS_WIDE') query = query.is('event_id', null);
    if (sp.get('eventId')) query = query.eq('event_id', sp.get('eventId')!);

    const { data, error } = await query;
    throwIfSupabaseError(error, 'listing found reports');

    let rows = data || [];
    if (sp.get('scope') === 'EVENT') {
      rows = rows.filter((r: Record<string, any>) => Boolean(r.event_id));
    }
    rows = applyReportFilters(rows, sp, 'found_at');

    const paged = rows.slice(skip, skip + limit);
    const eventMap = await fetchEventMapByIds(paged.map((i: Record<string, any>) => i.event_id));
    return sendSuccess(
      paged.map((i: Record<string, any>) =>
        serializeFoundReport(i, { includeReporterMetadata: true, eventMap })
      ),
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

    const body = createFoundReportSchema.parse(rawFields);
    const eventSummary = await validateOptionalEvent(body.eventId);
    const campus = await resolveActiveCampus();

    const { data: recentSame } = await sb
      .from('found_reports')
      .select('id, created_at')
      .eq('reporter_id', user.id)
      .eq('title', body.title)
      .eq('category', body.category)
      .eq('location_label', body.foundLocation)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recentSame && Date.now() - new Date(recentSame.created_at).getTime() < 15000) {
      throw new AppError(
        409,
        'DUPLICATE_SUBMISSION',
        'A duplicate found report was just submitted. Please check My Reports.'
      );
    }

    const uploadedImages = await storeUploadedImages(validatedFiles, {
      folder: 'found-reports',
      visibility: 'PUBLIC_THUMB',
    });

    const { data: report, error } = await sb
      .from('found_reports')
      .insert({
        campus_id: campus.id || null,
        reporter_id: user.id,
        title: body.title,
        category: body.category,
        brand: body.brand,
        primary_color: body.primaryColor,
        description: body.description,
        additional_observations: body.additionalObservations,
        images: uploadedImages,
        location_label: body.foundLocation,
        location_zone: body.campusZone,
        event_id: eventSummary ? eventSummary.id : null,
        event_location_id: body.eventLocationId || null,
        found_at: body.eventTimeStart.toISOString(),
        custody_type: body.custodyType,
        custody_location: body.custodyLocation,
        finder_private_clue: body.finderPrivateClue,
        available_for_future_matching: true,
        status: 'OPEN',
      })
      .select('*')
      .single();
    throwIfSupabaseError(error, 'creating found report');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'FOUND_REPORT_CREATED',
      resourceType: 'FoundReport',
      resourceId: report.id,
      ipAddress: getClientIp(req),
      metadata: { scope: report.event_id ? 'EVENT' : 'CAMPUS_WIDE' },
    });

    await createUserNotification({
      userId: user.id,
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
    return handleRouteError(err);
  }
}
