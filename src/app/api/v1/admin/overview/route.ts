import { type NextRequest } from 'next/server';
import { getSupabase } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { probeGeminiHealth } from '@/lib/server/ai/gemini';
import { throwIfSupabaseError } from '@/lib/server/errors';
import { handleRouteError, sendSuccess } from '@/lib/server/http';

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
    const sb = getSupabase();

    const [
      usersRes,
      belRes,
      lostRes,
      foundRes,
      pendingLostRes,
      pendingFoundRes,
      disputedRes,
      potentialMatchesRes,
      verifiedMatchesRes,
      returnedRes,
      activeEventsRes,
      geminiHealth,
    ] = await Promise.all([
      sb.from('users').select('id', { count: 'exact', head: true }),
      sb.from('belongings').select('id', { count: 'exact', head: true }),
      sb.from('lost_reports').select('id', { count: 'exact', head: true }),
      sb.from('found_reports').select('id', { count: 'exact', head: true }),
      sb
        .from('lost_reports')
        .select('id', { count: 'exact', head: true })
        .in('status', ['OPEN', 'MATCH_FOUND', 'VERIFYING']),
      sb
        .from('found_reports')
        .select('id', { count: 'exact', head: true })
        .in('status', ['OPEN', 'MATCH_FOUND', 'VERIFYING']),
      sb
        .from('verifications')
        .select('id', { count: 'exact', head: true })
        .eq('verdict', 'NEEDS_HUMAN_REVIEW'),
      sb
        .from('matches')
        .select('id', { count: 'exact', head: true })
        .in('status', ['PENDING_REVIEW', 'CLAIM_INITIATED']),
      sb.from('matches').select('id', { count: 'exact', head: true }).eq('status', 'VERIFIED'),
      sb.from('recoveries').select('id', { count: 'exact', head: true }).eq('status', 'COMPLETED'),
      sb.from('events').select('id', { count: 'exact', head: true }).eq('active', true),
      probeGeminiHealth(false),
    ]);

    throwIfSupabaseError(
      usersRes.error ||
        belRes.error ||
        lostRes.error ||
        foundRes.error ||
        pendingLostRes.error ||
        pendingFoundRes.error ||
        disputedRes.error ||
        potentialMatchesRes.error ||
        verifiedMatchesRes.error ||
        returnedRes.error ||
        activeEventsRes.error,
      'fetching admin overview'
    );

    const pendingLost = pendingLostRes.count ?? 0;
    const pendingFound = pendingFoundRes.count ?? 0;

    return sendSuccess({
      totalUsers: usersRes.count ?? 0,
      registeredItems: belRes.count ?? 0,
      lostReports: lostRes.count ?? 0,
      foundReports: foundRes.count ?? 0,
      pendingInvestigations: pendingLost,
      unresolvedReports: pendingLost + pendingFound,
      disputedClaims: disputedRes.count ?? 0,
      potentialMatches: potentialMatchesRes.count ?? 0,
      verifiedMatches: verifiedMatchesRes.count ?? 0,
      returnedItems: returnedRes.count ?? 0,
      activeEvents: activeEventsRes.count ?? 0,
      aiServiceHealth: {
        status: geminiHealth.aiProviderStatus === 'ready' ? 'ok' : 'degraded',
        degradedMode: geminiHealth.degradedMode,
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
