from app.config import get_settings
from app.providers.gemini_provider import GeminiUnavailableError, analyze_with_gemini
from app.providers.local_fallback import analyze_with_local_fallback
from app.schemas.analysis import AnalyzeRequest, AnalyzeResponse
from app.utils.image_loader import load_supported_images


async def run_intake_vision_analysis(request: AnalyzeRequest) -> AnalyzeResponse:
    settings = get_settings()
    loaded_images = await load_supported_images(
        image_urls=request.all_image_urls(),
        image_base64=request.imageBase64,
        timeout_seconds=settings.image_fetch_timeout_seconds,
        max_bytes=settings.max_image_bytes,
    )

    try:
        return await analyze_with_gemini(request, loaded_images, settings=settings)
    except GeminiUnavailableError as exc:
        return analyze_with_local_fallback(request, loaded_images, reason=str(exc))
