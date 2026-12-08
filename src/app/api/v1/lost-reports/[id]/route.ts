import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { fetchEventMapByIds } from '@/lib/server/campus';
import { deleteStoredImages } from '@/lib/server/storage';
import { recordAuditLog } from '@/lib/server/audit';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { updateLostReportSchema } from '@/lib/server/validators';
import { serializeLostReport } from '@/lib/server/serializers';

function assertLostAccess(report: Record<string, any>, user: { id: string; role: string }) {
  if (report.reporter_id !== user.id && user.role !== 'ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to access this lost report.');
  }
}

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(req);
    const { id } = await context.params;
    assertValidUuid(id, 'lost report id');

    const sb = getSupabase();
    const { data: report, error } = await sb
      .from('lost_reports')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(error, 'fetching lost report');

    if (!report) {
      throw new AppError(404, 'LOST_REPORT_NOT_FOUND', 'Lost report not found.');
    }

    const isOwnerOrAdmin = report.reporter_id === user.id || user.role === 'ADMIN';
    const eventMap = await fetchEventMapByIds([report.event_id]);
    return sendSuccess(
      serializeLostReport(report, eventMap, { includePrivateMeta: isOwnerOrAdmin })
    );
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(req);
    const { id } = await context.params;
    assertValidUuid(id, 'lost report id');

    const sb = getSupabase();
    const { data: report, error: findErr } = await sb
      .from('lost_reports')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding lost report to update');

    if (!report) throw new AppError(404, 'LOST_REPORT_NOT_FOUND', 'Lost report not found.');
    assertLostAccess(report, user);

    const body = updateLostReportSchema.parse(await req.json());
    const updates: Record<string, unknown> = {};
    if (body.title !== undefined) updates.title = body.title;
    if (body.category !== undefined) updates.category = body.category;
    if (body.brand !== undefined) updates.brand = body.brand;
    if (body.primaryColor !== undefined) updates.primary_color = body.primaryColor;
    if (body.description !== undefined) updates.description = body.description;
    if (body.distinctiveFeatures !== undefined) updates.distinctive_features = body.distinctiveFeatures;
    if (body.lastSeenLocation !== undefined) updates.location_label = body.lastSeenLocation;
    if (body.campusZone !== undefined) updates.location_zone = body.campusZone;
    if (body.privateProofNote !== undefined) updates.private_proof_note = body.privateProofNote;

    const { data: updated, error: updErr } = await sb
      .from('lost_reports')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating lost report');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'LOST_REPORT_UPDATED',
      resourceType: 'LostReport',
      resourceId: updated.id,
      ipAddress: getClientIp(req),
    });

    const eventMap = await fetchEventMapByIds([updated.event_id]);
    return sendSuccess(serializeLostReport(updated, eventMap));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { user } = await requireAuth(req);
    const { id } = await context.params;
    assertValidUuid(id, 'lost report id');

    const sb = getSupabase();
    const { data: report, error: findErr } = await sb
      .from('lost_reports')
      .select('id, reporter_id, belonging_id, images')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding lost report to delete');

    if (!report) throw new AppError(404, 'LOST_REPORT_NOT_FOUND', 'Lost report not found.');
    assertLostAccess(report, user);

    await deleteStoredImages(report.images || []);

    if (report.belonging_id) {
      await sb
        .from('belongings')
        .update({ status: 'REGISTERED_SAFE', active_lost_report_id: null })
        .eq('id', report.belonging_id);
    }

    const { error: delErr } = await sb.from('lost_reports').delete().eq('id', id);
    throwIfSupabaseError(delErr, 'deleting lost report');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'LOST_REPORT_DELETED',
      resourceType: 'LostReport',
      resourceId: id,
      ipAddress: getClientIp(req),
    });

    return sendSuccess({ deleted: true, id });
  } catch (err) {
    return handleRouteError(err);
  }
}
