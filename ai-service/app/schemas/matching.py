from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field
from app.schemas.analysis import ItemCategory, ReportType


class ReportItemInput(BaseModel):
    id: str = Field(..., min_length=1, max_length=120)
    reportType: ReportType
    category: ItemCategory
    title: str | None = Field(default=None, max_length=160)
    description: str = Field(..., min_length=5, max_length=2500)
    brand: str | None = Field(default=None, max_length=80)
    primaryColor: str | None = Field(default=None, max_length=60)
    distinctiveFeatures: str | None = Field(default=None, max_length=600)
    locationLabel: str | None = Field(default=None, max_length=160)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    eventId: str | None = Field(default=None, max_length=120)
    timestamp: datetime | None = None
    imageUrl: str | None = Field(default=None, max_length=2048)
    imageUrls: list[str] = Field(default_factory=list, max_length=5)
    imageBase64: str | None = Field(default=None, max_length=8_000_000)

    def all_image_urls(self) -> list[str]:
        urls = []
        if self.imageUrl:
            urls.append(self.imageUrl.strip())
        for u in self.imageUrls:
            if u and u.strip() and u.strip() not in urls:
                urls.append(u.strip())
        return urls[:5]


class MatchTargetInput(ReportItemInput):
    pass


class MatchCandidateInput(ReportItemInput):
    pass


class MatchRequest(BaseModel):
    targetReport: MatchTargetInput
    candidates: list[MatchCandidateInput] = Field(..., min_length=1, max_length=50)
    topK: int = Field(default=5, ge=1, le=20)
    minScore: float = Field(default=0.25, ge=0.0, le=1.0)


class MatchSignalBreakdown(BaseModel):
    categoryScore: float
    descriptionScore: float
    colorScore: float
    brandScore: float
    distinctiveFeaturesScore: float
    imageScore: float | None = None
    spatioTemporalScore: float


class RankedMatchResult(BaseModel):
    candidateId: str
    candidateReportType: ReportType
    overallScore: float
    signalBreakdown: MatchSignalBreakdown
    explanation: list[str]
    summary: str
    claimStatus: Literal["POTENTIAL_MATCH_REQUIRES_VERIFICATION"] = (
        "POTENTIAL_MATCH_REQUIRES_VERIFICATION"
    )
    requiresHumanVerification: bool = True


class MatchResponse(BaseModel):
    targetId: str
    totalCandidatesEvaluated: int
    matches: list[RankedMatchResult]
    degradedMode: bool
    degradedReason: str | None = None
    provider: str
    modelUsed: str
