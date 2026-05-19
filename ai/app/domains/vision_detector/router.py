from fastapi import APIRouter, File, UploadFile

from app.domains.vision_detector.schemas import ObjectCandidateExtractionResponse
from app.domains.vision_detector.service import extract_object_candidates

router = APIRouter()

@router.post(
    "/object-candidates",
    response_model=ObjectCandidateExtractionResponse,
    response_model_exclude_none=True,
)
async def extract_object_candidates_route(
    file: UploadFile = File(...),
) -> ObjectCandidateExtractionResponse:
    return await extract_object_candidates(file=file)
