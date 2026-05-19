from fastapi import APIRouter

from app.domains.report_service.schemas import ReportApiResponse, ReportRequest
from app.domains.report_service.service import generate_weekly_report

router = APIRouter()


@router.post("/generate", response_model=ReportApiResponse)
async def generate_report(request: ReportRequest):
    result = await generate_weekly_report(request)
    return ReportApiResponse(status=200, 
                             message="주간 리포트 생성 완료", 
                             data=result)
