import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { throwIfSupabaseError } from '@/lib/server/errors';
import { handleRouteError, sendSuccess } from '@/lib/server/http';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const sb = getSupabase();

    const [verRes, dupRes, matchRes] = await Promise.all([
      sb
        .from('verifications')
        .select('*')
        .in('verdict', ['NEEDS_HUMAN_REVIEW', 'PENDING_AI_EVALUATION'])
        .order('created_at', { ascending: false })
        .limit(50),
      sb
        .from('duplicate_report_groups')
        .select('*')
        .eq('status', 'SUSPECTED')
        .order('created_at', { ascending: false })
        .limit(20),
      sb
        .from('matches')
        .select('*')
        .eq('status', 'PENDING_REVIEW')
        .order('created_at', { ascending: false })
        .limit(30),
    ]);
    throwIfSupabaseError(
      verRes.error || dupRes.error || matchRes.error,
      'fetching admin review queue'
    );

    const items = [
      ...(verRes.data || []).map((v: Record<string, any>) => ({
        _id: v.id,
        kind: v.verdict === 'NEEDS_HUMAN_REVIEW' ? 'DISPUTED_CLAIM' : 'MANUAL_VERIFICATION',
        title: `Verification Review (Attempt #${v.attempt_number})`,
        summary: v.dispute_reason || `Match ${v.match_id} awaiting decision`,
        severity: v.verdict === 'NEEDS_HUMAN_REVIEW' ? 'HIGH' : 'MEDIUM',
        status: v.verdict,
        createdAt: v.created_at,
      })),
      ...(matchRes.data || []).map((m: Record<string, any>) => ({
        _id: m.id,
        kind: 'AMBIGUOUS_MATCH',
        title: `AI Candidate Match (${Math.round((m.scores?.overall || 0) * 100)}% similarity)`,
        summary: (m.explanation && m.explanation[0]) || 'Requires ownership verification',
        severity: (m.ambiguity_group_size || 1) > 1 ? 'MEDIUM' : 'LOW',
        status: m.status,
        createdAt: m.created_at,
      })),
      ...(dupRes.data || []).map((d: Record<string, any>) => ({
        _id: d.id,
        kind: 'STALE_REPORT',
        title: `Suspected Duplicate ${d.report_type} Reports`,
        summary: `${(d.duplicate_report_ids || []).length + 1} similar reports grouped`,
        severity: 'LOW',
        status: d.status,
        createdAt: d.created_at,
      })),
    ];

    return sendSuccess(items);
  } catch (err) {
    return handleRouteError(err);
  }
}
