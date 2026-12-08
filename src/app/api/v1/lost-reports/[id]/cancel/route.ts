import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { fetchEventMapByIds } from '@/lib/server/campus';
import { recordAuditLog } from '@/lib/server/audit';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { serializeLostReport } from '@/lib/server/serializers';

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
    throwIfSupabaseError(findErr, 'finding lost report to cancel');

    if (!report) throw new AppError(404, 'LOST_REPORT_NOT_FOUND', 'Lost report not found.');
    if (report.reporter_id !== user.id && user.role !== 'ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to cancel this lost report.');
    }

    const { data: updated, error: updErr } = await sb
      .from('lost_reports')
      .update({ status: 'CANCELLED', investigation_status: 'CANCELLED' })
      .eq('id', id)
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
      actorId: user.id,
      actorRole: user.role,
      action: 'LOST_REPORT_CANCELLED',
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
