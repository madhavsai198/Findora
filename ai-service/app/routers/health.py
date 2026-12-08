from fastapi import APIRouter, Query
from app.config import get_settings
from app.providers.gemini_provider import probe_gemini_health
from app.schemas.health import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse)
async def get_health(probe: bool = Query(default=True)) -> HealthResponse:
    settings = get_settings()
    gemini_configured = bool(settings.gemini_api_key and settings.gemini_api_key.strip())

    if probe:
        provider_status, degraded_mode, reason = await probe_gemini_health(force=False)
    elif gemini_configured:
        provider_status, degraded_mode, reason = ("ready", False, None)
    else:
        provider_status, degraded_mode, reason = (
            "unconfigured",
            True,
            "GEMINI_API_KEY is not configured.",
        )

    return HealthResponse(
        service="findora-ai-service",
        status="ok" if not degraded_mode else "degraded",
        geminiConfigured=gemini_configured,
        aiProvider="google-gemini",
        aiProviderStatus=provider_status,
        degradedMode=degraded_mode,
        degradedReason=reason,
    )
