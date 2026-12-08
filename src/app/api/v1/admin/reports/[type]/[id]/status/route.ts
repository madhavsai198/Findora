import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { recordAuditLog } from '@/lib/server/audit';
import { createUserNotification } from '@/lib/server/notifications';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, getClientIp, handleRouteError, sendSuccess } from '@/lib/server/http';
import { updateReportStatusSchema } from '@/lib/server/validators';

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

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  try {
    const { user } = await requireAdmin(req);
    const { type: rawType, id } = await context.params;
    assertValidUuid(id, 'report id');

    const type = rawType.toLowerCase();
    if (type !== 'lost' && type !== 'found') {
      throw new AppError(400, 'INVALID_REPORT_TYPE', 'Report type must be lost or found.');
    }

    const body = updateReportStatusSchema.parse(await req.json());
    const allowed = type === 'lost' ? LOST_STATUSES : FOUND_STATUSES;
    if (!allowed.has(body.status)) {
      throw new AppError(
        400,
        'INVALID_REPORT_STATUS',
        `Invalid status "${body.status}" for ${type} report.`
      );
    }

    const table = type === 'lost' ? 'lost_reports' : 'found_reports';
    const sb = getSupabase();

    const { data: existing, error: findErr } = await sb
      .from(table)
      .select('*')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding report for admin status update');

    if (!existing) throw new AppError(404, 'REPORT_NOT_FOUND', 'Report not found.');

    const { data: updated, error: updErr } = await sb
      .from(table)
      .update({ status: body.status })
      .eq('id', id)
      .select('*')
      .single();
    throwIfSupabaseError(updErr, 'updating report status by admin');

    await createUserNotification({
      userId: existing.reporter_id,
      type: 'SYSTEM',
      title: `${type === 'lost' ? 'Lost' : 'Found'} Report Status Updated`,
      message: `An administrator updated "${existing.title}" to status ${body.status}.${
        body.notes ? ` Note: ${body.notes}` : ''
      }`,
      linkTo: `/items/${existing.id}?kind=${type}`,
      metadata: { reportId: existing.id, reportType: type.toUpperCase(), status: body.status },
    });

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'ADMIN_REPORT_STATUS_UPDATED',
      resourceType: type === 'lost' ? 'LostReport' : 'FoundReport',
      resourceId: existing.id,
      ipAddress: getClientIp(req),
      metadata: { previousStatus: existing.status, status: body.status, notes: body.notes },
    });

    return sendSuccess({
      ...updated,
      _id: updated.id,
      reportType: type.toUpperCase(),
      createdAt: updated.created_at,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
