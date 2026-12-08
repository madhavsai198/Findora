from app.config import get_settings
from app.providers.gemini_provider import GeminiUnavailableError, compare_with_gemini
from app.providers.local_fallback import (
    compute_category_score,
    compute_image_histogram_similarity,
    compute_spatio_temporal_score,
    score_candidate_locally,
)
from app.schemas.matching import (
    MatchRequest,
    MatchResponse,
    MatchSignalBreakdown,
    RankedMatchResult,
)
from app.utils.image_loader import LoadedImage, load_supported_images


async def run_matching_pipeline(request: MatchRequest) -> MatchResponse:
    settings = get_settings()
    target = request.targetReport

    target_images = await load_supported_images(
        image_urls=target.all_image_urls(),
        image_base64=target.imageBase64,
        timeout_seconds=settings.image_fetch_timeout_seconds,
        max_bytes=settings.max_image_bytes,
    )

    candidate_images_map: dict[str, list[LoadedImage]] = {}
    for c in request.candidates:
        candidate_images_map[c.id] = await load_supported_images(
            image_urls=c.all_image_urls(),
            image_base64=c.imageBase64,
            timeout_seconds=settings.image_fetch_timeout_seconds,
            max_bytes=settings.max_image_bytes,
        )

    # First pass local scoring across all candidates to pick top pool (and as fallback)
    local_results: dict[str, RankedMatchResult] = {}
    for c in request.candidates:
        local_results[c.id] = score_candidate_locally(
            target=target,
            candidate=c,
            target_images=target_images,
            candidate_images=candidate_images_map[c.id],
        )

    ordered_for_gemini = sorted(
        request.candidates,
        key=lambda c: local_results[c.id].overallScore,
        reverse=True,
    )[: min(len(request.candidates), max(request.topK, 5))]

    try:
        gemini_map = await compare_with_gemini(
            target=target,
            candidates=ordered_for_gemini,
            target_images=target_images,
            candidate_images_map=candidate_images_map,
            settings=settings,
        )

        ranked: list[RankedMatchResult] = []
        for c in ordered_for_gemini:
            g = gemini_map.get(c.id)
            if not g:
                ranked.append(local_results[c.id])
                continue

            cat_score = compute_category_score(target.category, c.category)
            st_score = compute_spatio_temporal_score(target, c)
            img_score = g.imageSimilarity
            if img_score is None and target_images and candidate_images_map[c.id]:
                img_score = compute_image_histogram_similarity(
                    target_images, candidate_images_map[c.id]
                )

            if img_score is not None:
                overall = (
                    0.14 * cat_score
                    + 0.25 * g.descriptionSimilarity
                    + 0.13 * g.colorSimilarity
                    + 0.10 * g.brandSimilarity
                    + 0.13 * g.distinctiveFeatureSimilarity
                    + 0.13 * img_score
                    + 0.12 * st_score
                )
            else:
                overall = (
                    0.16 * cat_score
                    + 0.29 * g.descriptionSimilarity
                    + 0.15 * g.colorSimilarity
                    + 0.12 * g.brandSimilarity
                    + 0.15 * g.distinctiveFeatureSimilarity
                    + 0.13 * st_score
                )

            overall_rounded = round(min(1.0, max(0.0, overall)), 4)
            explanations = list(g.explanation)
            explanations.append(
                "Potential match only — ownership verification is required before claiming."
            )

            ranked.append(
                RankedMatchResult(
                    candidateId=c.id,
                    candidateReportType=c.reportType,
                    overallScore=overall_rounded,
                    signalBreakdown=MatchSignalBreakdown(
                        categoryScore=round(cat_score, 4),
                        descriptionScore=round(g.descriptionSimilarity, 4),
                        colorScore=round(g.colorSimilarity, 4),
                        brandScore=round(g.brandSimilarity, 4),
                        distinctiveFeaturesScore=round(g.distinctiveFeatureSimilarity, 4),
                        imageScore=round(img_score, 4) if img_score is not None else None,
                        spatioTemporalScore=round(st_score, 4),
                    ),
                    explanation=explanations,
                    summary=g.summary,
                    claimStatus="POTENTIAL_MATCH_REQUIRES_VERIFICATION",
                    requiresHumanVerification=True,
                )
            )

        filtered = [m for m in ranked if m.overallScore >= request.minScore]
        filtered.sort(key=lambda m: m.overallScore, reverse=True)

        return MatchResponse(
            targetId=target.id,
            totalCandidatesEvaluated=len(request.candidates),
            matches=filtered[: request.topK],
            degradedMode=False,
            degradedReason=None,
            provider="google-gemini",
            modelUsed=settings.gemini_model,
        )

    except GeminiUnavailableError as exc:
        fallback_matches = [
            m for m in local_results.values() if m.overallScore >= request.minScore
        ]
        fallback_matches.sort(key=lambda m: m.overallScore, reverse=True)

        return MatchResponse(
            targetId=target.id,
            totalCandidatesEvaluated=len(request.candidates),
            matches=fallback_matches[: request.topK],
            degradedMode=True,
            degradedReason=str(exc),
            provider="local-heuristic-fallback",
            modelUsed="tfidf-regex-pillow-fallback",
        )
