import logging
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.routers import analyze, health, match
from app.security import redact_secret

logger = logging.getLogger("findora.ai")


def create_app() -> FastAPI:
    app = FastAPI(
        title="FINDORA Python AI Service",
        version="0.1.0",
        docs_url="/api/v1/docs",
        openapi_url="/api/v1/openapi.json",
    )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        settings = get_settings()
        safe_msg = redact_secret(str(exc), settings.gemini_api_key)
        logger.error("Unhandled AI service error on %s: %s", request.url.path, safe_msg)
        return JSONResponse(
            status_code=500,
            content={
                "detail": {
                    "code": "AI_SERVICE_ERROR",
                    "message": "An internal AI service error occurred.",
                }
            },
        )

    app.include_router(health.router, prefix="/api/v1")
    app.include_router(analyze.router, prefix="/api/v1")
    app.include_router(match.router, prefix="/api/v1")

    return app


app = create_app()
