from fastapi import APIRouter, Depends, HTTPException, status
from app.agents.intake_vision_agent import run_intake_vision_analysis
from app.schemas.analysis import AnalyzeRequest, AnalyzeResponse
from app.security import verify_internal_secret

router = APIRouter(tags=["AI Analysis"], dependencies=[Depends(verify_internal_secret)])


@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze_item(payload: AnalyzeRequest) -> AnalyzeResponse:
    try:
        return await run_intake_vision_analysis(payload)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_ANALYSIS_INPUT", "message": str(exc)},
        ) from exc
