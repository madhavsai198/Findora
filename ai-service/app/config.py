from functools import lru_cache
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    port: int = Field(default=8000, alias="PORT")
    internal_api_secret: str = Field(
        default="findora_internal_secret_dev_2026",
        alias="INTERNAL_API_SECRET",
    )
    gemini_api_key: str = Field(default="", alias="GEMINI_API_KEY")
    gemini_model: str = Field(default="gemini-3.5-flash-lite", alias="GEMINI_MODEL")
    gemini_timeout_seconds: float = Field(default=15.0, alias="GEMINI_TIMEOUT_SECONDS")
    image_fetch_timeout_seconds: float = Field(default=8.0, alias="IMAGE_FETCH_TIMEOUT_SECONDS")
    max_image_bytes: int = Field(default=5 * 1024 * 1024, alias="MAX_IMAGE_BYTES")
    node_backend_callback_url: str = Field(
        default="http://localhost:5000/api/internal/ai-events",
        alias="NODE_BACKEND_CALLBACK_URL",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
