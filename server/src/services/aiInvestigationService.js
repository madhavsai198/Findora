import { env } from '../config/env.js';
import { getSupabase } from '../config/db.js';
import { logger } from '../config/logger.js';
import { createUserNotification } from './notificationService.js';
import { resolveActiveCampus } from './campusService.js';

const AI_TIMEOUT_MS = 20000;

let aiFetchImpl = null;
export function setAiFetchForTest(fn) {
  aiFetchImpl = fn;
}

async function callPythonAi(path, body) {
  const fetchFn = aiFetchImpl || fetch;
  const baseUrl = env.AI_SERVICE_URL.replace(/\/$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const response = await fetchFn(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Secret': env.INTERNAL_API_SECRET,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const msg =
        payload?.detail?.message ||
        payload?.detail ||
        `AI service returned HTTP ${response.status}`;
      throw new Error(String(msg));
    }
    return payload;
  } finally {
    clearTimeout(timer);
  }
}

function getExternalImageUrls(images = []) {
  return (images || [])
    .map((img) => img?.url)
    .filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u));
}

async function logAgentExecution({
  investigationRefId,
  entityType,
  entityId,
  agentName,
  triggerEvent,
  status,
  modelUsed = '',
  latencyMs = 0,
  inputSummary = {},
  outputSummary = {},
  error = null,
}) {
  try {
    const sb = getSupabase();
    await sb.from('agent_executions').insert({
      investigation_ref_id: investigationRefId,
      entity_type: entityType,
      entity_id: entityId,
      agent_name: agentName,
      trigger_event: triggerEvent,
      status,
      model_used: modelUsed,
      latency_ms: latencyMs,
      input_summary: inputSummary,
      output_summary: outputSummary,
      error,
    });
  } catch (err) {
    logger.warn('Failed to log agent execution', { error: err.message });
  }
}

function isCandidateCompatible(target, candidate, allowCrossEventMatching) {
  if (!candidate || candidate.id === target.id) return false;

  // Same event or either side is campus-wide (event_id is null)
  if (!target.event_id || !candidate.event_id || target.event_id === candidate.event_id) {
    return true;
  }

  // Cross-event matching only when campus policy explicitly permits it
  return Boolean(allowCrossEventMatching);
}

async function fetchOppositeCandidates(reportType, target, allowCrossEventMatching) {
  const sb = getSupabase();
  if (reportType === 'LOST') {
    const { data, error } = await sb
      .from('found_reports')
      .select('*')
      .eq('status', 'OPEN')
      .eq('available_for_future_matching', true)
      .order('found_at', { ascending: false })
      .limit(50);

    if (error) throw new Error(error.message);
    return (data || []).filter((c) => isCandidateCompatible(target, c, allowCrossEventMatching));
  }

  const { data, error } = await sb
    .from('lost_reports')
    .select('*')
    .in('status', ['OPEN', 'MATCH_FOUND'])
    .order('lost_at_start', { ascending: false })
    .limit(50);

  if (error) throw new Error(error.message);
  return (data || []).filter((c) => isCandidateCompatible(target, c, allowCrossEventMatching));
}

function toAiReportPayload(row, reportType) {
  return {
    id: row.id,
    reportType,
    category: row.category,
    title: row.title,
    description: row.description,
    brand: row.brand || null,
    primaryColor: row.primary_color || null,
    distinctiveFeatures: row.distinctive_features || row.additional_observations || null,
    locationLabel: row.location_label || null,
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    eventId: row.event_id || null,
    timestamp: reportType === 'LOST' ? row.lost_at_start : row.found_at,
    imageUrls: getExternalImageUrls(row.images),
  };
}

/**
 * Runs AI analysis and candidate matching for a saved LostReport or FoundReport.
 * Never deletes or loses the saved report if the Python AI service is temporarily unavailable.
 */
export async function investigateReportWithAi({ report, reportType }) {
  const sb = getSupabase();
  const entityType = reportType === 'LOST' ? 'LOST_REPORT' : 'FOUND_REPORT';
  const sourceTable = reportType === 'LOST' ? 'lost_reports' : 'found_reports';
  const investigationRefId = `inv_${report.id}`;

  const startedAt = Date.now();
  let analysisResult = null;
  let matchOutcome = { matchedCount: 0, matches: [], degradedMode: false };

  try {
    // 1. Analyze report text & uploaded Cloudinary images via Python AI Service
    const analyzePayload = {
      description: report.description,
      category: report.category,
      reportType,
      title: report.title,
      imageUrls: getExternalImageUrls(report.images),
    };

    analysisResult = await callPythonAi('/analyze', analyzePayload);

    await sb.from('item_ai_profiles').upsert(
      {
        campus_id: report.campus_id || null,
        source_type: entityType,
        source_id: report.id,
        extracted_attributes: {
          identifiedItemType: analysisResult.identifiedItemType,
          mainColor: analysisResult.mainColor,
          brand: analysisResult.brand,
          distinctiveVisualFeatures: analysisResult.distinctiveVisualFeatures,
          relevantKeywords: analysisResult.relevantKeywords,
        },
        canonical_summary: analysisResult.summary,
        identified_item_type: analysisResult.identifiedItemType,
        main_color: analysisResult.mainColor,
        brand: analysisResult.brand,
        distinctive_visual_features: analysisResult.distinctiveVisualFeatures || [],
        relevant_keywords: analysisResult.relevantKeywords || [],
        analysis_status: analysisResult.analysisStatus,
        provider: analysisResult.provider,
        model_used: analysisResult.modelUsed,
        degraded_mode: Boolean(analysisResult.degradedMode),
        degraded_reason: analysisResult.degradedReason || null,
      },
      { onConflict: 'source_type,source_id' }
    );

    await logAgentExecution({
      investigationRefId,
      entityType,
      entityId: report.id,
      agentName: 'INTAKE',
      triggerEvent: `${reportType}_REPORTED`,
      status: analysisResult.degradedMode ? 'DEGRADED' : 'SUCCEEDED',
      modelUsed: analysisResult.modelUsed || '',
      latencyMs: Date.now() - startedAt,
      outputSummary: {
        analysisStatus: analysisResult.analysisStatus,
        provider: analysisResult.provider,
      },
    });

    // 2. Fetch compatible opposite-side candidates & run AI matching
    const campus = await resolveActiveCampus();
    const candidates = await fetchOppositeCandidates(
      reportType,
      report,
      campus.allowCrossEventMatching
    );

    const oppositeType = reportType === 'LOST' ? 'FOUND' : 'LOST';
    if (candidates.length > 0) {
      const matchStart = Date.now();
      const matchResp = await callPythonAi('/match', {
        targetReport: toAiReportPayload(report, reportType),
        candidates: candidates.map((c) => toAiReportPayload(c, oppositeType)),
        topK: 5,
        minScore: 0.35,
      });

      const candidateMap = new Map(candidates.map((c) => [c.id, c]));
      const persistedMatches = [];

      for (const ranked of matchResp.matches || []) {
        const candRow = candidateMap.get(ranked.candidateId);
        if (!candRow) continue;

        const lostRow = reportType === 'LOST' ? report : candRow;
        const foundRow = reportType === 'FOUND' ? report : candRow;

        const matchRowPayload = {
          lost_source_type: 'LOST_REPORT',
          lost_report_id: lostRow.id,
          belonging_id: lostRow.belonging_id || null,
          found_report_id: foundRow.id,
          lost_user_id: lostRow.reporter_id,
          found_user_id: foundRow.reporter_id,
          scores: {
            overall: ranked.overallScore,
            attributeScore: Number(
              (
                ((ranked.signalBreakdown?.categoryScore || 0) +
                  (ranked.signalBreakdown?.colorScore || 0) +
                  (ranked.signalBreakdown?.brandScore || 0)) /
                3
              ).toFixed(4)
            ),
            textSemanticScore: ranked.signalBreakdown?.descriptionScore || 0,
            imageVisualScore: ranked.signalBreakdown?.imageScore ?? 0,
            spatioTemporalScore: ranked.signalBreakdown?.spatioTemporalScore || 0,
          },
          explanation: ranked.explanation || [],
          ambiguity_group_size: (matchResp.matches || []).length,
          status: 'PENDING_REVIEW',
        };

        // Check existing match pair to stay idempotent on retries
        const { data: existingMatch } = await sb
          .from('matches')
          .select('id')
          .eq('lost_report_id', lostRow.id)
          .eq('found_report_id', foundRow.id)
          .maybeSingle();

        let savedMatch;
        if (existingMatch) {
          const { data: updatedMatch } = await sb
            .from('matches')
            .update({
              scores: matchRowPayload.scores,
              explanation: matchRowPayload.explanation,
              ambiguity_group_size: matchRowPayload.ambiguity_group_size,
            })
            .eq('id', existingMatch.id)
            .select('*')
            .single();
          savedMatch = updatedMatch;
        } else {
          const { data: insertedMatch } = await sb
            .from('matches')
            .insert(matchRowPayload)
            .select('*')
            .single();
          savedMatch = insertedMatch;

          if (savedMatch) {
            await createUserNotification({
              userId: lostRow.reporter_id,
              type: 'MATCH_FOUND',
              title: 'Possible Match Found — Verification Required',
              message: `AI Matching surfaced a potential match (${Math.round(
                ranked.overallScore * 100
              )}% similarity) for "${lostRow.title}". Ownership verification is required before claiming.`,
              linkTo: '/investigations',
              metadata: { matchId: savedMatch.id },
            });
          }
        }

        if (savedMatch) {
          persistedMatches.push(savedMatch);
        }
      }

      matchOutcome = {
        matchedCount: persistedMatches.length,
        matches: persistedMatches,
        degradedMode: Boolean(matchResp.degradedMode),
      };

      await logAgentExecution({
        investigationRefId,
        entityType,
        entityId: report.id,
        agentName: 'MATCHING',
        triggerEvent: `${reportType}_REPORTED`,
        status: matchResp.degradedMode ? 'DEGRADED' : 'SUCCEEDED',
        modelUsed: matchResp.modelUsed || '',
        latencyMs: Date.now() - matchStart,
        outputSummary: {
          evaluated: candidates.length,
          persistedMatches: persistedMatches.length,
        },
      });
    }

    // 3. Update report status cleanly without auto-confirming ownership
    if (reportType === 'LOST') {
      await sb
        .from(sourceTable)
        .update({
          investigation_status:
            matchOutcome.matchedCount > 0 ? 'MATCH_CANDIDATES_READY' : 'MONITORING',
          ...(matchOutcome.matchedCount > 0 ? { status: 'MATCH_FOUND' } : {}),
        })
        .eq('id', report.id);
    } else if (matchOutcome.matchedCount > 0) {
      await sb
        .from(sourceTable)
        .update({ status: 'MATCH_FOUND' })
        .eq('id', report.id);
    }

    return {
      aiStatus: analysisResult.degradedMode ? 'DEGRADED' : 'COMPLETED',
      analysis: analysisResult,
      matchedCount: matchOutcome.matchedCount,
      degradedMode: Boolean(analysisResult.degradedMode || matchOutcome.degradedMode),
      aiError: null,
    };
  } catch (err) {
    logger.warn('AI service failed during report investigation; report preserved in Supabase', {
      reportId: report.id,
      reportType,
      error: err.message,
    });

    await logAgentExecution({
      investigationRefId,
      entityType,
      entityId: report.id,
      agentName: 'ORCHESTRATOR',
      triggerEvent: `${reportType}_REPORTED`,
      status: 'FAILED',
      latencyMs: Date.now() - startedAt,
      error: err.message,
    });

    if (reportType === 'LOST') {
      await sb
        .from('lost_reports')
        .update({ investigation_status: 'PENDING_AI' })
        .eq('id', report.id);
    }

    return {
      aiStatus: 'AI_RETRY_PENDING',
      analysis: null,
      matchedCount: 0,
      degradedMode: true,
      aiError: 'AI investigation temporarily unavailable; your report was saved safely and can be retried.',
    };
  }
}
