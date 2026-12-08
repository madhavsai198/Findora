import { getSupabase } from '../config/db.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parsePagination, buildPaginationMeta } from '../utils/pagination.js';
import { recordAuditLog } from '../services/auditService.js';
import { throwIfSupabaseError } from '../utils/supabaseErrors.js';

function assertMatchAccess(match, user) {
  const isLostUser = match.lost_user_id === user.id;
  const isFoundUser = match.found_user_id === user.id;
  const isAdmin = user.role === 'ADMIN';
  if (!isLostUser && !isFoundUser && !isAdmin) {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to view this match.');
  }
}

async function serializeMatch(match) {
  const sb = getSupabase();

  const [{ data: found }, { data: lost }, { data: latestVerification }] = await Promise.all([
    sb.from('found_reports').select('*').eq('id', match.found_report_id).maybeSingle(),
    match.lost_report_id
      ? sb.from('lost_reports').select('*').eq('id', match.lost_report_id).maybeSingle()
      : Promise.resolve({ data: null }),
    sb
      .from('verifications')
      .select('verdict')
      .eq('match_id', match.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return {
    _id: match.id,
    lostSourceType: match.lost_source_type,
    lostSourceId: match.lost_report_id || match.belonging_id || '',
    foundReportId: match.found_report_id,
    scores: match.scores || {},
    explanation: match.explanation || [],
    ambiguityGroupSize: match.ambiguity_group_size || 1,
    status: match.status,
    verificationStatus: latestVerification ? latestVerification.verdict : 'NOT_STARTED',
    foundSummary: found
      ? {
          title: found.title,
          category: found.category,
          locationLabel: found.location_label || '',
          foundAt: found.found_at,
          images: (found.images || []).filter((img) => img.visibility !== 'VERIFIED_ONLY'),
          custodyType: found.custody_type,
        }
      : undefined,
    lostSummary: lost
      ? {
          title: lost.title,
          category: lost.category,
          locationLabel: lost.location_label || '',
          lostAt: lost.lost_at_start,
        }
      : undefined,
    createdAt: match.created_at,
    updatedAt: match.updated_at,
  };
}

export async function listMyMatches(req, res, next) {
  try {
    const sb = getSupabase();
    const { page, limit, skip } = parsePagination(req.query);

    const { data: matches, count, error } = await sb
      .from('matches')
      .select('*', { count: 'exact' })
      .or(`lost_user_id.eq.${req.user.id},found_user_id.eq.${req.user.id}`)
      .order('created_at', { ascending: false })
      .range(skip, skip + limit - 1);
    throwIfSupabaseError(error, 'listing matches');

    const serialized = await Promise.all((matches || []).map(serializeMatch));
    return sendSuccess(res, serialized, 200, buildPaginationMeta(page, limit, count ?? 0));
  } catch (err) {
    return next(err);
  }
}

export async function getMatchById(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: match, error } = await sb
      .from('matches')
      .select('*')
      .eq('id', req.params.matchId)
      .maybeSingle();
    throwIfSupabaseError(error, 'fetching match');

    if (!match) {
      return next(new AppError(404, 'MATCH_NOT_FOUND', 'Match record not found.'));
    }

    assertMatchAccess(match, req.user);
    return sendSuccess(res, await serializeMatch(match));
  } catch (err) {
    return next(err);
  }
}

export async function getMatchStatus(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: match, error } = await sb
      .from('matches')
      .select('*')
      .eq('id', req.params.matchId)
      .maybeSingle();
    throwIfSupabaseError(error, 'fetching match status');

    if (!match) {
      return next(new AppError(404, 'MATCH_NOT_FOUND', 'Match record not found.'));
    }

    assertMatchAccess(match, req.user);

    const { data: latestVerification, error: vErr } = await sb
      .from('verifications')
      .select('verdict, never_image_only_checked')
      .eq('match_id', match.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    throwIfSupabaseError(vErr, 'fetching latest verification');

    return sendSuccess(res, {
      matchId: match.id,
      status: match.status,
      verificationVerdict: latestVerification?.verdict || 'NOT_STARTED',
      recoveryUnlocked:
        latestVerification?.verdict === 'VERIFIED' &&
        latestVerification?.never_image_only_checked === true,
      updatedAt: match.updated_at,
    });
  } catch (err) {
    return next(err);
  }
}

export async function dismissMatch(req, res, next) {
  try {
    const sb = getSupabase();
    const { data: match, error: findErr } = await sb
      .from('matches')
      .select('*')
      .eq('id', req.params.matchId)
      .maybeSingle();
    throwIfSupabaseError(findErr, 'finding match to dismiss');

    if (!match) {
      return next(new AppError(404, 'MATCH_NOT_FOUND', 'Match record not found.'));
    }

    assertMatchAccess(match, req.user);

    const { data: updated, error: updErr } = await sb
      .from('matches')
      .update({ status: 'DISMISSED' })
      .eq('id', req.params.matchId)
      .select('id, status')
      .single();
    throwIfSupabaseError(updErr, 'dismissing match');

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'MATCH_DISMISSED',
      resourceType: 'Match',
      resourceId: updated.id,
      ipAddress: req.ip,
    });

    return sendSuccess(res, { matchId: updated.id, status: updated.status });
  } catch (err) {
    return next(err);
  }
}
