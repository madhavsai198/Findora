import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { fetchEventMapByIds } from '@/lib/server/campus';
import { deleteStoredImages } from '@/lib/server/storage';
import { recordAuditLog } from '@/lib/server/audit';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { updateFoundReportSchema } from '@/lib/server/validators';
import { serializeFoundReport } from '@/lib/server/serializers';

function assertFoundAccess(report: Record<string, any>, user: { id: string; role: string }) {
  if (report.reporter_id !== user.id && user.role !== 'ADMIN') {
    throw new AppError(
      403,
      'FORBIDDEN',
      'You are not authorized to access or modify this found report.'
    );
  }
}

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(req);
    const { id } = await context.params;
    assertValidUuid(id, 'found report id');

    const sb = getSupabase();
    const { data: report, error } = await sb
      .from('found_reports')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(error, 'fetching found report');

    if (!report) {
      throw new AppError(404, 'FOUND_REPORT_NOT_FOUND', 'Found report not found.');
    }

    const includeReporterMetadata = report.reporter_id === user.id || user.role === 'ADMIN';
    const eventMap = await fetchEventMapByIds([report.event_id]);
    return sendSuccess(serializeFoundReport(report, { includeReporterMetadata, eventMap }));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(req);
    const { id } = await context.params;
    assertValidUuid(id, 'found report id');

    const sb = getSupabase();
    const { data: report, error: findErr } = await sb
      .from('found_reports')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding found report to update');

    if (!report) throw new AppError(404, 'FOUND_REPORT_NOT_FOUND', 'Found report not found.');
    assertFoundAccess(report, user);

    const body = updateFoundReportSchema.parse(await req.json());
    const updates: Record<string, unknown> = {};
    if (body.title !== undefined) updates.title = body.title;
    if (body.category !== undefined) updates.category = body.category;
    if (body.brand !== undefined) updates.brand = body.brand;
    if (body.primaryColor !== undefined) updates.primary_color = body.primaryColor;
    if (body.description !== undefined) updates.description = body.description;
    if (body.additionalObservations !== undefined)
      updates.additional_observations = body.additionalObservations;
    if (body.foundLocation !== undefined) updates.location_label = body.foundLocation;
    if (body.campusZone !== undefined) updates.location_zone = body.campusZone;
    if (body.custodyType !== undefined) updates.custody_type = body.custodyType;
    if (body.custodyLocation !== undefined) updates.custody_location = body.custodyLocation;
    if (body.finderPrivateClue !== undefined) updates.finder_private_clue = body.finderPrivateClue;

    const { data: updated, error: updErr } = await sb
      .from('found_reports')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating found report');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'FOUND_REPORT_UPDATED',
      resourceType: 'FoundReport',
      resourceId: updated.id,
      ipAddress: getClientIp(req),
    });

    const eventMap = await fetchEventMapByIds([updated.event_id]);
    return sendSuccess(serializeFoundReport(updated, { includeReporterMetadata: true, eventMap }));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(req);
    const { id } = await context.params;
    assertValidUuid(id, 'found report id');

    const sb = getSupabase();
    const { data: report, error: findErr } = await sb
      .from('found_reports')
      .select('id, reporter_id, images')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding found report to delete');

    if (!report) throw new AppError(404, 'FOUND_REPORT_NOT_FOUND', 'Found report not found.');
    assertFoundAccess(report, user);

    await deleteStoredImages(report.images || []);

    const { error: delErr } = await sb.from('found_reports').delete().eq('id', id);
    throwIfSupabaseError(delErr, 'deleting found report');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'FOUND_REPORT_DELETED',
      resourceType: 'FoundReport',
      resourceId: id,
      ipAddress: getClientIp(req),
    });

    return sendSuccess({ deleted: true, id });
  } catch (err) {
    return handleRouteError(err);
  }
}
