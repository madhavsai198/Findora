import asyncio
import json
import time
from typing import Any

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from app.config import Settings, get_settings
from app.schemas.analysis import AnalyzeRequest, AnalyzeResponse
from app.schemas.matching import MatchCandidateInput, MatchTargetInput
from app.security import redact_secret
from app.utils.image_loader import LoadedImage


class GeminiAnalysisSchema(BaseModel):
    identifiedItemType: str
    mainColor: str | None = None
    brand: str | None = None
    distinctiveVisualFeatures: list[str] = Field(default_factory=list)
    relevantKeywords: list[str] = Field(default_factory=list)
    summary: str


class GeminiCandidateComparisonSchema(BaseModel):
    candidateId: str
    descriptionSimilarity: float = Field(ge=0.0, le=1.0)
    colorSimilarity: float = Field(ge=0.0, le=1.0)
    brandSimilarity: float = Field(ge=0.0, le=1.0)
    distinctiveFeatureSimilarity: float = Field(ge=0.0, le=1.0)
    imageSimilarity: float | None = Field(default=None, ge=0.0, le=1.0)
    explanation: list[str] = Field(default_factory=list)
    summary: str


class GeminiMatchBatchSchema(BaseModel):
    comparisons: list[GeminiCandidateComparisonSchema]


class GeminiUnavailableError(RuntimeError):
    """Raised cleanly when Gemini is unconfigured, times out, or returns an API error."""


_HEALTH_CACHE: dict[str, Any] = {"checked_at": 0.0, "status": None, "reason": None}


def _create_client(api_key: str) -> genai.Client:
    return genai.Client(api_key=api_key)


async def probe_gemini_health(force: bool = False) -> tuple[str, bool, str | None]:
    """
    Returns (aiProviderStatus, degradedMode, degradedReason).
    status is one of: 'ready', 'unconfigured', 'unavailable'.
    """
    settings = get_settings()
    if not settings.gemini_api_key or not settings.gemini_api_key.strip():
        return ("unconfigured", True, "GEMINI_API_KEY is not configured.")

    now = time.monotonic()
    ttl = 30.0 if _HEALTH_CACHE["status"] == "ready" else 3.0
    if not force and _HEALTH_CACHE["status"] and (now - _HEALTH_CACHE["checked_at"] < ttl):
        return (
            _HEALTH_CACHE["status"],
            _HEALTH_CACHE["status"] != "ready",
            _HEALTH_CACHE["reason"],
        )

    def _sync_probe() -> None:
        client = _create_client(settings.gemini_api_key)
        client.models.count_tokens(model=settings.gemini_model, contents="ping")

    try:
        await asyncio.wait_for(asyncio.to_thread(_sync_probe), timeout=10.0)
        _HEALTH_CACHE.update({"checked_at": now, "status": "ready", "reason": None})
        return ("ready", False, None)
    except Exception as exc:
        safe_reason = redact_secret(str(exc), settings.gemini_api_key)[:260]
        _HEALTH_CACHE.update(
            {
                "checked_at": now,
                "status": "unavailable",
                "reason": f"Gemini API probe failed: {safe_reason or type(exc).__name__}",
            }
        )
        return ("unavailable", True, _HEALTH_CACHE["reason"])


async def analyze_with_gemini(
    request: AnalyzeRequest,
    loaded_images: list[LoadedImage],
    settings: Settings | None = None,
) -> AnalyzeResponse:
    cfg = settings or get_settings()
    if not cfg.gemini_api_key or not cfg.gemini_api_key.strip():
        raise GeminiUnavailableError("GEMINI_API_KEY is not configured.")

    prompt = (
        "You are FINDORA's Lost & Found Intake & Vision Analyst. "
        "Analyze the item report below and any attached photographs.\n"
        "STRICT RULES:\n"
        "1. ONLY report attributes explicitly present in the description or clearly visible in the image(s).\n"
        "2. NEVER invent, guess, or fabricate brands, colors, serial numbers, or marks.\n"
        "3. If brand or color cannot be identified reliably, return null for that field.\n"
        "4. Return concise factual summary and relevant search keywords.\n\n"
        f"Report Type: {request.reportType}\n"
        f"Reported Category: {request.category}\n"
        f"Title: {request.title or 'N/A'}\n"
        f"Description: {request.description}\n"
    )

    contents: list[Any] = [prompt]
    for img in loaded_images:
        contents.append(types.Part.from_bytes(data=img.bytes_data, mime_type=img.mime_type))

    def _call() -> GeminiAnalysisSchema:
        client = _create_client(cfg.gemini_api_key)
        response = client.models.generate_content(
            model=cfg.gemini_model,
            contents=contents,
            config=types.GenerateContentConfig(
                temperature=0.1,
                response_mime_type="application/json",
                response_schema=GeminiAnalysisSchema,
            ),
        )
        raw_text = response.text or ""
        return GeminiAnalysisSchema.model_validate(json.loads(raw_text))

    try:
        parsed = await asyncio.wait_for(
            asyncio.to_thread(_call),
            timeout=cfg.gemini_timeout_seconds,
        )
    except asyncio.TimeoutError as exc:
        raise GeminiUnavailableError(
            f"Gemini request timed out after {cfg.gemini_timeout_seconds}s."
        ) from exc
    except Exception as exc:
        safe_msg = redact_secret(str(exc), cfg.gemini_api_key)[:260]
        raise GeminiUnavailableError(f"Gemini inference unavailable: {safe_msg}") from exc

    return AnalyzeResponse(
        identifiedItemType=parsed.identifiedItemType,
        mainColor=parsed.mainColor,
        brand=parsed.brand,
        distinctiveVisualFeatures=parsed.distinctiveVisualFeatures,
        relevantKeywords=parsed.relevantKeywords,
        summary=parsed.summary,
        analysisStatus="COMPLETED",
        degradedMode=False,
        degradedReason=None,
        provider="google-gemini",
        modelUsed=cfg.gemini_model,
        imagesProcessed=len(loaded_images),
    )


async def compare_with_gemini(
    target: MatchTargetInput,
    candidates: list[MatchCandidateInput],
    target_images: list[LoadedImage],
    candidate_images_map: dict[str, list[LoadedImage]],
    settings: Settings | None = None,
) -> dict[str, GeminiCandidateComparisonSchema]:
    cfg = settings or get_settings()
    if not cfg.gemini_api_key or not cfg.gemini_api_key.strip():
        raise GeminiUnavailableError("GEMINI_API_KEY is not configured.")

    candidate_blocks = []
    for c in candidates:
        candidate_blocks.append(
            {
                "candidateId": c.id,
                "reportType": c.reportType,
                "category": c.category,
                "title": c.title,
                "description": c.description,
                "brand": c.brand,
                "primaryColor": c.primaryColor,
                "distinctiveFeatures": c.distinctiveFeatures,
                "locationLabel": c.locationLabel,
                "hasAttachedImages": len(candidate_images_map.get(c.id, [])) > 0,
            }
        )

    prompt = (
        "You are FINDORA's Lost & Found Matching Analyst. "
        "Compare the TARGET report against each CANDIDATE report.\n"
        "STRICT RULES:\n"
        "1. Only compare traits actually observed in the descriptions or attached images.\n"
        "2. Do NOT claim ownership is proven — every match is only a potential match requiring human verification.\n"
        "3. Score each signal between 0.0 and 1.0 accurately; set imageSimilarity to null unless both target and candidate have images.\n"
        "4. Provide 2-4 factual bullet points in explanation.\n\n"
        f"TARGET REPORT:\n{json.dumps(target.model_dump(mode='json', exclude={'imageBase64'}), indent=2)}\n\n"
        f"CANDIDATES:\n{json.dumps(candidate_blocks, indent=2)}\n"
    )

    contents: list[Any] = [prompt]
    if target_images:
        contents.append("Target item image(s):")
        for img in target_images[:2]:
            contents.append(types.Part.from_bytes(data=img.bytes_data, mime_type=img.mime_type))

    for c in candidates:
        imgs = candidate_images_map.get(c.id, [])
        if imgs:
            contents.append(f"Candidate {c.id} image(s):")
            for img in imgs[:2]:
                contents.append(types.Part.from_bytes(data=img.bytes_data, mime_type=img.mime_type))

    def _call() -> GeminiMatchBatchSchema:
        client = _create_client(cfg.gemini_api_key)
        response = client.models.generate_content(
            model=cfg.gemini_model,
            contents=contents,
            config=types.GenerateContentConfig(
                temperature=0.1,
                response_mime_type="application/json",
                response_schema=GeminiMatchBatchSchema,
            ),
        )
        raw_text = response.text or ""
        return GeminiMatchBatchSchema.model_validate(json.loads(raw_text))

    try:
        batch = await asyncio.wait_for(
            asyncio.to_thread(_call),
            timeout=cfg.gemini_timeout_seconds,
        )
    except asyncio.TimeoutError as exc:
        raise GeminiUnavailableError(
            f"Gemini matching timed out after {cfg.gemini_timeout_seconds}s."
        ) from exc
    except Exception as exc:
        safe_msg = redact_secret(str(exc), cfg.gemini_api_key)[:260]
        raise GeminiUnavailableError(f"Gemini matching unavailable: {safe_msg}") from exc

    return {item.candidateId: item for item in batch.comparisons}
