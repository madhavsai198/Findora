from typing import Literal
from pydantic import BaseModel


class HealthResponse(BaseModel):
    service: str = "findora-ai-service"
    status: Literal["ok", "degraded"]
    geminiConfigured: bool
    aiProvider: str
    aiProviderStatus: Literal["ready", "unconfigured", "unavailable"]
    degradedMode: bool
    degradedReason: str | None = None
