from typing import Any, Dict

from app.domains.report_service.constants import EMOTION_LABEL_SET

_SCORE_SUM_TOLERANCE = 0.01


def check_emotion_state_schema(response: Dict[str, Any]) -> Dict[str, Any]:
    """emotion_state 필드가 유효한 구조와 값 범위를 만족하는지 확인한다."""
    emotion_state = response.get("emotion_state")
    if emotion_state is None:
        return {"passed": False, "reason": "emotion_state field missing"}

    emotion_scores = emotion_state.get("emotion_scores")
    emotion_summary = emotion_state.get("emotion_summary", "")

    if not isinstance(emotion_scores, list):
        return {"passed": False, "reason": "emotion_scores is not a list"}

    if len(emotion_scores) != 3:
        return {"passed": False, "reason": f"emotion_scores count is not 3: {len(emotion_scores)}"}

    for item in emotion_scores:
        name = item.get("emotion_name")
        score = item.get("score")
        if name not in EMOTION_LABEL_SET:
            return {"passed": False, "reason": f"invalid emotion_name: {name}"}
        if not isinstance(score, (int, float)) or not (0.0 <= score <= 1.0):
            return {"passed": False, "reason": f"score out of range: {name}={score}"}

    total = sum(item["score"] for item in emotion_scores)
    if abs(total - 1.0) > _SCORE_SUM_TOLERANCE:
        return {"passed": False, "reason": f"score sum is not 1.0: {total:.2f}"}

    if not emotion_summary:
        return {"passed": False, "reason": "emotion_summary is empty"}

    return {
        "passed": True,
        "top_emotions": [item["emotion_name"] for item in emotion_scores],
        "top_scores": [item["score"] for item in emotion_scores],
        "score_sum": round(total, 2),
    }


def run_emotion_analyzer_checks(response: Dict[str, Any]) -> Dict[str, Any]:
    """emotion_analyzer 출력을 LLM 없이 코드로만 검증한다."""
    schema = check_emotion_state_schema(response)
    return {
        "passed": schema["passed"],
        "emotion_state_schema": schema,
    }
