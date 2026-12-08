from typing import Literal
from pydantic import BaseModel, Field, field_validator

ItemCategory = Literal[
    "ELECTRONICS",
    "WALLET_ID",
    "KEYS",
    "BAG",
    "ACCESSORIES",
    "DOCUMENTS",
    "OTHER",
]

ReportType = Literal["LOST", "FOUND", "REGISTER"]


class AnalyzeRequest(BaseModel):
    description: str = Field(..., min_length=5, max_length=2500)
    category: ItemCategory
    reportType: ReportType
    title: str | None = Field(default=None, max_length=160)
    imageUrl: str | None = Field(default=None, max_length=2048)
    imageUrls: list[str] = Field(default_factory=list, max_length=5)
    imageBase64: str | None = Field(default=None, max_length=8_000_000)

    @field_validator("description")
    @classmethod
    def strip_description(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 5:
            raise ValueError("Description must contain at least 5 non-whitespace characters.")
        return cleaned

    def all_image_urls(self) -> list[str]:
        urls = []
        if self.imageUrl:
            urls.append(self.imageUrl.strip())
        for u in self.imageUrls:
            if u and u.strip() and u.strip() not in urls:
                urls.append(u.strip())
        return urls[:5]


class AnalyzeResponse(BaseModel):
    identifiedItemType: str
    mainColor: str | None = None
    brand: str | None = None
    distinctiveVisualFeatures: list[str] = Field(default_factory=list)
    relevantKeywords: list[str] = Field(default_factory=list)
    summary: str
    analysisStatus: Literal["COMPLETED", "DEGRADED"]
    degradedMode: bool
    degradedReason: str | None = None
    provider: str
    modelUsed: str
    imagesProcessed: int = 0
