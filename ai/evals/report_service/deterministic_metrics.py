import sys
from pathlib import Path
from typing import Any, Dict

from pydantic import ValidationError
from app.domains.report_service.schemas import ReportResponse

AI_ROOT = Path(__file__).resolve().parents[2]
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))



def check_required_fields(response: Dict[str, Any]) -> Dict[str, Any]:
    """ReportResponse 스키마 전체를 검증한다."""
    try:
        ReportResponse.model_validate(response)
        return {"passed": True, "errors": []}
    except ValidationError as e:
        errors = [".".join(str(loc) for loc in err["loc"]) for err in e.errors()]
        return {"passed": False, "errors": errors}


def build_operational_metrics(measured_latency_ms: int) -> Dict[str, Any]:
    """runner에서 측정한 end-to-end latency를 기록한다."""
    return {"measured_latency_ms": measured_latency_ms}


def run_common_checks(
    response: Dict[str, Any], measured_latency_ms: int, skip_schema: bool = False
) -> Dict[str, Any]:
    """모든 기능에 공통으로 적용되는 검사를 실행한다."""
    if skip_schema:
        required_fields = {"passed": True, "errors": [], "skipped": True}
    else:
        required_fields = check_required_fields(response)
    return {
        "passed": required_fields["passed"],
        "required_fields": required_fields,
        "operational": build_operational_metrics(measured_latency_ms),
    }
