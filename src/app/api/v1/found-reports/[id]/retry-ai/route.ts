import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAuth } from '@/lib/server/auth';
import { fetchEventMapByIds } from '@/lib/server/campus';
import { investigateReportWithAi } from '@/lib/server/ai/investigator';
import { AppError, throwIfSupabaseError } from '@/lib/server/errors';
import { assertValidUuid, handleRouteError, sendSuccess } from '@/lib/server/http';
import { serializeFoundReport } from '@/lib/server/serializers';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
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
    throwIfSupabaseError(findErr, 'finding found report for AI retry');

    if (!report) throw new AppError(404, 'FOUND_REPORT_NOT_FOUND', 'Found report not found.');
    if (report.reporter_id !== user.id && user.role !== 'ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to access this found report.');
    }

    const aiOutcome = await investigateReportWithAi({ report, reportType: 'FOUND' });
    const { data: refreshed } = await sb.from('found_reports').select('*').eq('id', id).maybeSingle();
    const eventMap = await fetchEventMapByIds([report.event_id]);

    return sendSuccess({
      report: serializeFoundReport(refreshed || report, { includeReporterMetadata: true, eventMap }),
      ...aiOutcome,
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
