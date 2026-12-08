from fastapi import APIRouter, Depends, HTTPException, status
from app.agents.matching_agent import run_matching_pipeline
from app.schemas.matching import MatchRequest, MatchResponse
from app.security import verify_internal_secret

router = APIRouter(tags=["AI Matching"], dependencies=[Depends(verify_internal_secret)])


@router.post("/match", response_model=MatchResponse)
async def match_reports(payload: MatchRequest) -> MatchResponse:
    try:
        return await run_matching_pipeline(payload)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_MATCH_INPUT", "message": str(exc)},
        ) from exc
