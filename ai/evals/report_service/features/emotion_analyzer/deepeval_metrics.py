import json
import sys
from pathlib import Path
from typing import Any, Dict, List

AI_ROOT = Path(__file__).resolve().parents[4]
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))

from deepeval.metrics import GEval
from deepeval.test_case import LLMTestCase, LLMTestCaseParams

from evals.report_service.deepeval_metrics import GMSJudgeModel


def _format_conversation_text(case: Dict[str, Any]) -> str:
    req = case.get("request", case)
    lines = []
    for session in req.get("chat_history", []):
        for msg in session.get("messages", []):
            role = "아이" if msg.get("sender_type") == "USER" else "AI"
            lines.append(f"{role}: {msg['content']}")
    return "\n".join(lines)


def build_test_case(case: Dict[str, Any], response: Dict[str, Any]) -> LLMTestCase:
    emotion_state = response.get("emotion_state", {})
    # compute_emotion_direct 경유 시 raw 15개 점수 포함, API 경유 시 빈 dict
    emotion_scores_raw = response.get("emotion_scores_raw", {})
    top_emotions = emotion_state.get("emotion_scores", [])
    emotion_summary = emotion_state.get("emotion_summary", "")

    input_text = _format_conversation_text(case)
    actual_output = json.dumps(
        {
            "emotion_scores_raw": emotion_scores_raw,
            "top_emotions": top_emotions,
            "emotion_summary": emotion_summary,
        },
        ensure_ascii=False,
        indent=2,
    )

    return LLMTestCase(input=input_text, actual_output=actual_output)


def score_case(
    case: Dict[str, Any], response: Dict[str, Any], metrics: List[Any]
) -> Dict[str, Any]:
    test_case = build_test_case(case, response)
    metric_results = {}

    for metric in metrics:
        metric.measure(test_case)
        metric_results[metric.name] = {
            "score": metric.score,
            "reason": metric.reason,
            "success": metric.success,
        }

    final_score = sum(item["score"] for item in metric_results.values()) / len(metric_results)
    return {"metrics": metric_results, "final_score": final_score}


def build_geval_metrics() -> List[GEval]:
    judge_model = GMSJudgeModel()
    evaluation_params = [
        LLMTestCaseParams.INPUT,
        LLMTestCaseParams.ACTUAL_OUTPUT,
    ]

    return [
        GEval(
            name="conversation_emotion_match",
            criteria=(
                "Evaluate whether the child's emotion analysis results are consistent "
                "with the overall conversation flow. "
                "The actual_output contains top_emotions (top 3 detected emotions with normalized scores) "
                "and emotion_summary. "
                "1. Do the top_emotions match the emotions expressed in the conversation? "
                "2. Are short responses like 'yes' or 'no' correctly interpreted in context? "
                "For example, if the AI asked 'Were you scared?' and the child answered 'yes', "
                "fear should appear in the top emotions. "
                "3. Are emotions absent from the conversation not ranked highly?"
            ),
            evaluation_params=evaluation_params,
            model=judge_model,
            threshold=0.7,
        ),
        GEval(
            name="score_distribution",
            criteria=(
                "Evaluate whether the emotion score distribution in emotion_scores_raw is reasonable. "
                "If emotion_scores_raw is empty, evaluate based on the top_emotions scores instead. "
                "1. Fail if all scores are 0.0 — this indicates no analysis was performed. "
                "2. Fail if all scores are identical — this indicates no discriminative power. "
                "3. Do emotions relevant to the conversation receive meaningfully higher scores "
                "than emotions unrelated to the conversation?"
            ),
            evaluation_params=evaluation_params,
            model=judge_model,
            threshold=0.7,
        ),
        GEval(
            name="comment_relevance",
            criteria=(
                "Evaluate whether the emotion_summary appropriately reflects the conversation content "
                "and the emotion analysis results. "
                "1. Does the emotion_summary reflect what actually happened in the conversation? "
                "2. Is the emotion_summary consistent with the top_emotions? "
                "3. Is the language natural and easy to understand for parents of young children?"
            ),
            evaluation_params=evaluation_params,
            model=judge_model,
            threshold=0.7,
        ),
    ]
