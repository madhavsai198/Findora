import secrets
from fastapi import Header, HTTPException, status
from app.config import get_settings


def verify_internal_secret(
    x_internal_secret: str | None = Header(default=None, alias="X-Internal-Secret"),
) -> None:
    """Validate service-to-service authentication via X-Internal-Secret."""
    settings = get_settings()
    if not x_internal_secret:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "code": "MISSING_INTERNAL_SECRET",
                "message": "X-Internal-Secret header is required.",
            },
        )

    if not secrets.compare_digest(x_internal_secret, settings.internal_api_secret):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "INVALID_INTERNAL_SECRET",
                "message": "Invalid internal service secret.",
            },
        )


def redact_secret(text: str, secret: str) -> str:
    """Ensure secret values never leak into error reasons or logs."""
    if not text:
        return text
    if secret and len(secret) > 6:
        return text.replace(secret, "[REDACTED]")
    return text
