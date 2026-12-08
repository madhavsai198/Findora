import { getSupabase } from '../db';
import { getServerEnv } from '../env';
import { resolveActiveCampus } from '../campus';
import { createUserNotification } from '../notifications';
import { loadSupportedImages } from './imageLoader';
import {
  analyzeWithLocalFallback,
  computeCategoryScore,
  computeSpatioTemporalScore,
  scoreCandidateLocally,
} from './fallback';
import {
  analyzeWithGemini,
  compareWithGemini,
  GeminiUnavailableError,
} from './gemini';
import type {
  AnalyzeInput,
  AnalyzeOutput,
  MatchOutput,
  MatchReportInput,
  RankedMatchResult,
} from './types';

export interface AiPipelineHooks {
  analyze?: (input: AnalyzeInput) => Promise<AnalyzeOutput>;
  match?: (input: {
    targetReport: MatchReportInput;
    candidates: MatchReportInput[];
    topK?: number;
    minScore?: number;
  }) => Promise<MatchOutput>;
}

let testHooks: AiPipelineHooks | null = null;
export function setAiPipelineHooksForTest(hooks: AiPipelineHooks | null) {
  testHooks = hooks;
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Number(Math.min(1, Math.max(0, n)).toFixed(4));
}

export async function runAnalyzePipeline(input: AnalyzeInput): Promise<AnalyzeOutput> {
  if (testHooks?.analyze) {
    return testHooks.analyze(input);
  }

  const loadedImages = await loadSupportedImages({
    imageUrls: input.imageUrls,
    imageBase64: input.imageBase64,
  });

  try {
    return await analyzeWithGemini(input, loadedImages);
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Gemini service unavailable.';
    return analyzeWithLocalFallback(input, loadedImages.length, reason);
  }
}

export async function runMatchingPipeline(params: {
  targetReport: MatchReportInput;
  candidates: MatchReportInput[];
  topK?: number;
  minScore?: number;
}): Promise<MatchOutput> {
  if (testHooks?.match) {
    return testHooks.match(params);
  }

  const { targetReport, candidates, topK = 5, minScore = 0.35 } = params;
  const env = getServerEnv();

  const localResults = new Map<string, RankedMatchResult>();
  for (const cand of candidates) {
    if (cand.id === targetReport.id) continue;
    localResults.set(cand.id, scoreCandidateLocally(targetReport, cand));
  }

  const orderedForGemini = candidates
    .filter((c) => c.id !== targetReport.id)
    .sort(
      (a, b) =>
        (localResults.get(b.id)?.overallScore || 0) - (localResults.get(a.id)?.overallScore || 0)
    )
    .slice(0, Math.max(topK, 5));

  if (orderedForGemini.length === 0) {
    return {
      targetId: targetReport.id,
      totalCandidatesEvaluated: 0,
      matches: [],
      degradedMode: false,
      degradedReason: null,
      provider: 'google-gemini',
      modelUsed: env.GEMINI_MODEL,
    };
  }

  try {
    const targetImages = await loadSupportedImages({
      imageUrls: targetReport.imageUrls,
      imageBase64: targetReport.imageBase64,
    });
    const candImagesMap = new Map<string, Awaited<ReturnType<typeof loadSupportedImages>>>();
    for (const c of orderedForGemini) {
      candImagesMap.set(
        c.id,
        await loadSupportedImages({ imageUrls: c.imageUrls, imageBase64: c.imageBase64 })
      );
    }

    const geminiMap = await compareWithGemini(
      targetReport,
      orderedForGemini,
      targetImages,
      candImagesMap
    );

    const ranked: RankedMatchResult[] = [];
    for (const c of orderedForGemini) {
      const g = geminiMap.get(c.id);
      if (!g) {
        const local = localResults.get(c.id);
        if (local) ranked.push(local);
        continue;
      }

      const catScore = computeCategoryScore(targetReport.category, c.category);
      const stScore = computeSpatioTemporalScore(targetReport, c);
      const imgScore = g.imageSimilarity;
      const descScore = clamp01(g.descriptionSimilarity);
      const colorScore = clamp01(g.colorSimilarity);
      const brandScore = clamp01(g.brandSimilarity);
      const featScore = clamp01(g.distinctiveFeatureSimilarity);

      const overall =
        imgScore !== null && imgScore !== undefined
          ? 0.14 * catScore +
            0.25 * descScore +
            0.13 * colorScore +
            0.1 * brandScore +
            0.13 * featScore +
            0.13 * clamp01(imgScore) +
            0.12 * stScore
          : 0.16 * catScore +
            0.29 * descScore +
            0.15 * colorScore +
            0.12 * brandScore +
            0.15 * featScore +
            0.13 * stScore;

      ranked.push({
        candidateId: c.id,
        candidateReportType: c.reportType,
        overallScore: clamp01(overall),
        signalBreakdown: {
          categoryScore: clamp01(catScore),
          descriptionScore: descScore,
          colorScore,
          brandScore,
          distinctiveFeaturesScore: featScore,
          imageScore: imgScore !== null && imgScore !== undefined ? clamp01(imgScore) : null,
          spatioTemporalScore: clamp01(stScore),
        },
        explanation: [
          ...(g.explanation || []),
          'Potential match only — ownership verification is required before claiming.',
        ],
        summary: g.summary,
        claimStatus: 'POTENTIAL_MATCH_REQUIRES_VERIFICATION',
        requiresHumanVerification: true,
      });
    }

    const filtered = ranked
      .filter((m) => m.overallScore >= minScore)
      .sort((a, b) => b.overallScore - a.overallScore)
      .slice(0, topK);

    return {
      targetId: targetReport.id,
      totalCandidatesEvaluated: candidates.length,
      matches: filtered,
      degradedMode: false,
      degradedReason: null,
      provider: 'google-gemini',
      modelUsed: env.GEMINI_MODEL,
    };
  } catch (err) {
    const reason =
      err instanceof GeminiUnavailableError || err instanceof Error
        ? err.message
        : 'Gemini matching unavailable';
    const fallbackMatches = [...localResults.values()]
      .filter((m) => m.overallScore >= minScore)
      .sort((a, b) => b.overallScore - a.overallScore)
      .slice(0, topK);

    return {
      targetId: targetReport.id,
      totalCandidatesEvaluated: candidates.length,
      matches: fallbackMatches,
      degradedMode: true,
      degradedReason: reason,
      provider: 'local-heuristic-fallback',
      modelUsed: 'tfidf-regex-fallback',
    };
  }
}

function getExternalImageUrls(images: Array<{ url?: string }> = []): string[] {
  return (images || [])
    .map((img) => img?.url)
    .filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u));
}

function isCandidateCompatible(
  target: Record<string, any>,
  candidate: Record<string, any>,
  allowCrossEventMatching: boolean
): boolean {
  if (!candidate || candidate.id === target.id) return false;
  if (!target.event_id || !candidate.event_id || target.event_id === candidate.event_id) {
    return true;
  }
  return Boolean(allowCrossEventMatching);
}

function toMatchInput(row: Record<string, any>, reportType: 'LOST' | 'FOUND'): MatchReportInput {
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

async function logAgentExecution(payload: {
  investigationRefId: string;
  entityType: string;
  entityId: string;
  agentName: string;
  triggerEvent: string;
  status: string;
  modelUsed?: string;
  latencyMs?: number;
  outputSummary?: Record<string, unknown>;
  error?: string | null;
}) {
  try {
    const sb = getSupabase();
    await sb.from('agent_executions').insert({
      investigation_ref_id: payload.investigationRefId,
      entity_type: payload.entityType,
      entity_id: payload.entityId,
      agent_name: payload.agentName,
      trigger_event: payload.triggerEvent,
      status: payload.status,
      model_used: payload.modelUsed || '',
      latency_ms: payload.latencyMs || 0,
      input_summary: {},
      output_summary: payload.outputSummary || {},
      error: payload.error || null,
    });
  } catch {
    // Telemetry skip
  }
}

export async function investigateReportWithAi({
  report,
  reportType,
}: {
  report: Record<string, any>;
  reportType: 'LOST' | 'FOUND';
}) {
  const sb = getSupabase();
  const entityType = reportType === 'LOST' ? 'LOST_REPORT' : 'FOUND_REPORT';
  const sourceTable = reportType === 'LOST' ? 'lost_reports' : 'found_reports';
  const investigationRefId = `inv_${report.id}`;
  const startedAt = Date.now();

  try {
    const analysisResult = await runAnalyzePipeline({
      description: report.description,
      category: report.category,
      reportType,
      title: report.title,
      imageUrls: getExternalImageUrls(report.images),
    });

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
        distinctive_visual_features: analysisResult.distinctiveVisualFeatures,
        relevant_keywords: analysisResult.relevantKeywords,
        analysis_status: analysisResult.analysisStatus,
        provider: analysisResult.provider,
        model_used: analysisResult.modelUsed,
        degraded_mode: analysisResult.degradedMode,
        degraded_reason: analysisResult.degradedReason,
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
      modelUsed: analysisResult.modelUsed,
      latencyMs: Date.now() - startedAt,
      outputSummary: {
        analysisStatus: analysisResult.analysisStatus,
        provider: analysisResult.provider,
      },
    });

    const campus = await resolveActiveCampus();
    const { data: rawCandidates, error: candErr } =
      reportType === 'LOST'
        ? await sb
            .from('found_reports')
            .select('*')
            .eq('status', 'OPEN')
            .eq('available_for_future_matching', true)
            .order('found_at', { ascending: false })
            .limit(50)
        : await sb
            .from('lost_reports')
            .select('*')
            .in('status', ['OPEN', 'MATCH_FOUND'])
            .order('lost_at_start', { ascending: false })
            .limit(50);

    if (candErr) throw new Error(candErr.message);

    const candidates = (rawCandidates || []).filter((c: Record<string, any>) =>
      isCandidateCompatible(report, c, campus.allowCrossEventMatching)
    );
    const oppositeType = reportType === 'LOST' ? 'FOUND' : 'LOST';

    let matchedCount = 0;
    let matchDegraded = false;

    if (candidates.length > 0) {
      const matchStart = Date.now();
      const matchResp = await runMatchingPipeline({
        targetReport: toMatchInput(report, reportType),
        candidates: candidates.map((c: Record<string, any>) => toMatchInput(c, oppositeType)),
        topK: 5,
        minScore: 0.35,
      });

      const candidateMap = new Map<string, Record<string, any>>(
        candidates.map((c: Record<string, any>) => [c.id, c])
      );
      const persistedMatches: Record<string, any>[] = [];

      for (const ranked of matchResp.matches) {
        const candRow = candidateMap.get(ranked.candidateId);
        if (!candRow) continue;

        const lostRow = reportType === 'LOST' ? report : candRow;
        const foundRow = reportType === 'FOUND' ? report : candRow;

        const matchPayload = {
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
                ((ranked.signalBreakdown.categoryScore || 0) +
                  (ranked.signalBreakdown.colorScore || 0) +
                  (ranked.signalBreakdown.brandScore || 0)) /
                3
              ).toFixed(4)
            ),
            textSemanticScore: ranked.signalBreakdown.descriptionScore || 0,
            imageVisualScore: ranked.signalBreakdown.imageScore ?? 0,
            spatioTemporalScore: ranked.signalBreakdown.spatioTemporalScore || 0,
          },
          explanation: ranked.explanation || [],
          ambiguity_group_size: matchResp.matches.length,
          status: 'PENDING_REVIEW',
        };

        const { data: existingMatch } = await sb
          .from('matches')
          .select('id')
          .eq('lost_report_id', lostRow.id)
          .eq('found_report_id', foundRow.id)
          .maybeSingle();

        let savedMatch: Record<string, any> | null = null;
        if (existingMatch) {
          const { data: upd } = await sb
            .from('matches')
            .update({
              scores: matchPayload.scores,
              explanation: matchPayload.explanation,
              ambiguity_group_size: matchPayload.ambiguity_group_size,
            })
            .eq('id', existingMatch.id)
            .select('*')
            .single();
          savedMatch = upd;
        } else {
          const { data: ins } = await sb
            .from('matches')
            .insert(matchPayload)
            .select('*')
            .single();
          savedMatch = ins;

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

        if (savedMatch) persistedMatches.push(savedMatch);
      }

      matchedCount = persistedMatches.length;
      matchDegraded = matchResp.degradedMode;

      await logAgentExecution({
        investigationRefId,
        entityType,
        entityId: report.id,
        agentName: 'MATCHING',
        triggerEvent: `${reportType}_REPORTED`,
        status: matchResp.degradedMode ? 'DEGRADED' : 'SUCCEEDED',
        modelUsed: matchResp.modelUsed,
        latencyMs: Date.now() - matchStart,
        outputSummary: { evaluated: candidates.length, persistedMatches: matchedCount },
      });
    }

    if (reportType === 'LOST') {
      await sb
        .from(sourceTable)
        .update({
          investigation_status: matchedCount > 0 ? 'MATCH_CANDIDATES_READY' : 'MONITORING',
          ...(matchedCount > 0 ? { status: 'MATCH_FOUND' } : {}),
        })
        .eq('id', report.id);
    } else if (matchedCount > 0) {
      await sb.from(sourceTable).update({ status: 'MATCH_FOUND' }).eq('id', report.id);
    }

    return {
      aiStatus: analysisResult.degradedMode ? 'DEGRADED' : 'COMPLETED',
      analysis: analysisResult,
      matchedCount,
      degradedMode: Boolean(analysisResult.degradedMode || matchDegraded),
      aiError: null,
    };
  } catch (err) {
    await logAgentExecution({
      investigationRefId,
      entityType,
      entityId: report.id,
      agentName: 'ORCHESTRATOR',
      triggerEvent: `${reportType}_REPORTED`,
      status: 'FAILED',
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : String(err),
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
      aiError:
        'AI investigation temporarily unavailable; your report was saved safely and can be retried.',
    };
  }
}
