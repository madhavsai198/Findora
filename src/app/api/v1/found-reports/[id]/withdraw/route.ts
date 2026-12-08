import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { fetchEventMapByIds } from '@/lib/server/campus';
import { recordAuditLog } from '@/lib/server/audit';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { serializeFoundReport } from '@/lib/server/serializers';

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
    throwIfSupabaseError(findErr, 'finding found report to withdraw');

    if (!report) throw new AppError(404, 'FOUND_REPORT_NOT_FOUND', 'Found report not found.');
    if (report.reporter_id !== user.id && user.role !== 'ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to withdraw this found report.');
    }

    const { data: updated, error: updErr } = await sb
      .from('found_reports')
      .update({ status: 'WITHDRAWN', available_for_future_matching: false })
      .eq('id', id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'withdrawing found report');

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'FOUND_REPORT_WITHDRAWN',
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
