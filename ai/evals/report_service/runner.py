import argparse
import csv
import json
import logging
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi.testclient import TestClient

# app 패키지와 evals 패키지를 import할 수 있도록 ai 루트를 sys.path에 추가한다.
AI_ROOT = Path(__file__).resolve().parents[2]
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))

logging.basicConfig(
    level=logging.WARNING,
    format="%(asctime)s [%(name)s] %(levelname)s: %(message)s",
)

from evals.report_service.deterministic_metrics import run_common_checks
from evals.report_service.features.guide_generator.deepeval_metrics import build_geval_metrics, score_case
from evals.report_service.features.guide_generator.deterministic_metrics import run_guide_generator_checks
from evals.report_service.features.development_analyzer.deterministic_metrics import run_development_analyzer_checks
from evals.report_service.features.word_frequency_analyzer.deterministic_metrics import run_word_frequency_checks
from evals.report_service.features.emotion_analyzer.deterministic_metrics import run_emotion_analyzer_checks
from evals.report_service.features.emotion_analyzer.deepeval_metrics import (
    build_geval_metrics as build_emotion_geval_metrics,
    score_case as score_emotion_case,
)
from app.domains.report_service.modules.word_frequency_analyzer import _compute_word_frequency


CASES_PATH = Path(__file__).resolve().parent / "cases" / "basic_cases.json"
REPORTS_DIR = Path(__file__).resolve().parent / "reports"
REPORTS_DIR.mkdir(exist_ok=True)


def validate_gms_key() -> None:
    from app.core.config import settings

    if settings.gms_key:
        return

    raise RuntimeError(
        "GMS_KEY가 비어 있습니다. .env에 GMS_KEY를 설정한 뒤 다시 실행하세요."
    )


def call_report_api(client: TestClient, request_body: Dict[str, Any]) -> Dict[str, Any]:
    response = client.post("/api/v1/report/generate", json=request_body)
    if response.status_code >= 400:
        raise RuntimeError(response.text)
    return response.json()


def compute_development_direct(request_body: Dict[str, Any]) -> tuple[Dict[str, Any], Dict[str, Any]]:
    """
    API를 거치지 않고 development_analyzer 모듈을 직접 호출한다.

    Returns:
        (eval_response, raw_response) 튜플.
        eval_response: development_status dict — eval 지표 계산에 사용.
        raw_response: utterance_tokens 포함 — raw_results.json 저장용.
    """
    import asyncio
    from app.domains.report_service.modules.development_analyzer import _kiwi, analyze_development_status

    conversation = [
        {
            "role": "child" if msg.get("sender_type") == "USER" else "ai",
            "message": msg["content"],
        }
        for session in request_body.get("chat_history", [])
        for msg in session.get("messages", [])
    ]

    utterances = [turn["message"] for turn in conversation if turn["role"] == "child"]
    utterance_tokens = []
    for utt in utterances:
        if not utt or not utt.strip():
            continue
        tokens = _kiwi.tokenize(utt)
        utterance_tokens.append({
            "utterance": utt,
            "tokens": [t.form for t in tokens],
            "count": len(tokens),
        })

    result = asyncio.run(analyze_development_status(conversation))
    development_result = result.model_dump()

    eval_response = {"development_status": development_result}
    raw_response = {"development_status": {**development_result, "utterance_tokens": utterance_tokens}}
    return eval_response, raw_response


def compute_emotion_direct(request_body: Dict[str, Any]) -> tuple[Dict[str, Any], Dict[str, Any]]:
    """
    API를 거치지 않고 emotion_analyzer 모듈을 직접 호출한다.

    Returns:
        (eval_response, raw_response) 튜플.
        eval_response: emotion_state dict — eval 지표 계산에 사용.
        raw_response: emotion_state + emotion_scores_raw(15개 원시 점수) — raw_results.json 및 deepeval 저장용.
    """
    import asyncio
    from app.domains.report_service.modules.emotion_analyzer import _call_llm_analysis, _postprocess

    conversation = [
        {
            "role": "child" if msg.get("sender_type") == "USER" else "ai",
            "message": msg["content"],
        }
        for session in request_body.get("chat_history", [])
        for msg in session.get("messages", [])
    ]

    llm_response = asyncio.run(_call_llm_analysis(conversation))
    result = _postprocess(llm_response)
    emotion_dict = result.model_dump()

    eval_response = {"emotion_state": emotion_dict}
    raw_response = {
        "emotion_state": emotion_dict,
        "emotion_scores_raw": llm_response.emotion_scores,
    }
    return eval_response, raw_response


def compute_word_frequency_direct(request_body: Dict[str, Any]) -> tuple[Dict[str, Any], Dict[str, Any]]:
    """
    API를 거치지 않고 word_frequency_analyzer 모듈을 직접 호출한다.

    Returns:
        (eval_response, raw_response) 튜플.
        eval_response: keywords 필드만 포함 — eval 지표 계산에 사용.
        raw_response: eval_response와 동일.
    """
    utterances = [
        msg["content"]
        for session in request_body.get("chat_history", [])
        for msg in session.get("messages", [])
        if msg.get("sender_type") == "USER"
    ]

    result = _compute_word_frequency(utterances)

    keywords = {
        "total_words_spoken": result.total_words_spoken,
        "top_words": [
            {"keyword": w.word, "frequency": w.count}
            for w in result.top_words
        ],
    }

    response = {"keywords": keywords}
    return response, response


def write_summary_csv(all_results: List[Dict[str, Any]], run_dir: Path) -> None:
    deepeval_rows = [
        r for r in all_results
        if r.get("features", {}).get("guide_generator", {}).get("deepeval")
    ]
    if not deepeval_rows:
        return

    metric_names = list(deepeval_rows[0]["features"]["guide_generator"]["deepeval"]["metrics"].keys())
    path = run_dir / "summary.csv"

    with path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["case_id", *metric_names, "final_score"])
        for row in deepeval_rows:
            de = row["features"]["guide_generator"]["deepeval"]
            writer.writerow([
                row["case_id"],
                *[de["metrics"][m]["score"] for m in metric_names],
                de["final_score"],
            ])


def write_summary_md(all_results: List[Dict[str, Any]], run_dir: Path) -> None:
    total = len(all_results)
    success_rows = [r for r in all_results if r.get("success")]

    # operational 집계
    op_rows = [
        r["common"]["operational"] for r in success_rows
        if r.get("common", {}).get("operational")
    ]
    avg_latency = int(sum(o["measured_latency_ms"] for o in op_rows) / len(op_rows)) if op_rows else None

    lines = [
        "# Report Service Eval Summary",
        "",
        f"- total_cases: {total}",
        f"- success_cases: {len(success_rows)}",
        "",
        "## Common",
        "",
        f"- schema_validation: {sum(1 for r in success_rows if r.get('common', {}).get('required_fields', {}).get('passed'))} / {len(success_rows)} passed",
    ]
    if avg_latency is not None:
        lines.append(f"- avg_measured_latency_ms: {avg_latency}")

    # guide_generator 섹션
    deepeval_rows = [
        r for r in success_rows
        if r.get("features", {}).get("guide_generator", {}).get("deepeval")
    ]
    if deepeval_rows:
        det_rows = [
            r for r in success_rows
            if r.get("features", {}).get("guide_generator", {}).get("deterministic")
        ]
        det_pass_count = sum(
            1 for r in det_rows if r["features"]["guide_generator"]["deterministic"]["passed"]
        )
        metric_names = list(deepeval_rows[0]["features"]["guide_generator"]["deepeval"]["metrics"].keys())
        metric_averages = {
            m: sum(r["features"]["guide_generator"]["deepeval"]["metrics"][m]["score"] for r in deepeval_rows) / len(deepeval_rows)
            for m in metric_names
        }
        final_average = sum(r["features"]["guide_generator"]["deepeval"]["final_score"] for r in deepeval_rows) / len(deepeval_rows)

        lines.extend([
            "",
            "## guide_generator",
            "",
            "### Deterministic",
            "",
            f"- passed: {det_pass_count} / {len(det_rows)}",
            "",
            "### LLM Judge (GEval)",
            "",
            f"- evaluated_cases: {len(deepeval_rows)}",
            f"- final_score_average: {final_average:.4f}",
            "",
            "#### Metric Averages",
            "",
        ])
        for m, avg in metric_averages.items():
            lines.append(f"- {m}: {avg:.4f}")

        lines.extend([
            "",
            "#### Case Scores",
            "",
            "| case_id | det | final_score |",
            "| --- | :---: | ---: |",
        ])
        for row in deepeval_rows:
            det = row.get("features", {}).get("guide_generator", {}).get("deterministic", {})
            det_mark = "OK" if det.get("passed") else "FAIL"
            lines.append(f"| {row['case_id']} | {det_mark} | {row['features']['guide_generator']['deepeval']['final_score']:.4f} |")

    # development_analyzer 섹션
    dev_rows = [
        r for r in success_rows
        if r.get("features", {}).get("development_analyzer", {}).get("deterministic")
    ]
    if dev_rows:
        det_results = [r["features"]["development_analyzer"]["deterministic"] for r in dev_rows]
        mlu_rows = [d["mlu_m_range"] for d in det_results]
        sc_rows = [d.get("sentence_completeness", {}) for d in det_results]

        mlu_evaluated = [m for m in mlu_rows if not m.get("skipped")]
        mlu_passed = sum(1 for m in mlu_evaluated if m.get("passed"))
        mlu_scores = [m["mlu_score"] for m in mlu_evaluated if m.get("mlu_score") is not None]
        avg_mlu = sum(mlu_scores) / len(mlu_scores) if mlu_scores else None

        sc_evaluated = [s for s in sc_rows if not s.get("skipped")]
        sc_passed = sum(1 for s in sc_evaluated if s.get("passed"))
        sc_scores = [s["sentence_completeness_pct"] for s in sc_evaluated if s.get("sentence_completeness_pct") is not None]
        avg_sc = sum(sc_scores) / len(sc_scores) if sc_scores else None

        lines.extend([
            "",
            "## development_analyzer",
            "",
            "### Deterministic",
            "",
            f"- mlu_m_range: {mlu_passed} / {len(mlu_evaluated)} passed",
            f"- sentence_completeness: {sc_passed} / {len(sc_evaluated)} passed",
        ])
        if avg_mlu is not None:
            lines.append(f"- avg_mlu_score: {avg_mlu:.2f}")
        if avg_sc is not None:
            lines.append(f"- avg_sentence_completeness_pct: {avg_sc:.1f}")

        lines.extend([
            "",
            "#### Case Scores",
            "",
            "| case_id | mlu_score | sentence_completeness_pct | passed |",
            "| --- | ---: | ---: | :---: |",
        ])
        for row, mlu, sc in zip(dev_rows, mlu_rows, sc_rows):
            mlu_val = "-" if mlu.get("skipped") else mlu.get("mlu_score", "-")
            sc_val = "-" if sc.get("skipped") else sc.get("sentence_completeness_pct", "-")
            det = row["features"]["development_analyzer"]["deterministic"]
            mark = "OK" if det.get("passed") else "FAIL"
            lines.append(f"| {row['case_id']} | {mlu_val} | {sc_val} | {mark} |")

    em_rows = [
        r for r in success_rows
        if r.get("features", {}).get("emotion_analyzer", {}).get("deterministic")
    ]
    if em_rows:
        schema_results = [
            r["features"]["emotion_analyzer"]["deterministic"]["emotion_state_schema"]
            for r in em_rows
        ]
        det_passed = sum(1 for s in schema_results if s.get("passed"))

        lines.extend([
            "",
            "## emotion_analyzer",
            "",
            "### Deterministic",
            "",
            f"- emotion_state_schema: {det_passed} / {len(em_rows)} passed",
        ])

        em_deepeval_rows = [
            r for r in em_rows
            if r.get("features", {}).get("emotion_analyzer", {}).get("deepeval")
        ]
        if em_deepeval_rows:
            metric_names = list(
                em_deepeval_rows[0]["features"]["emotion_analyzer"]["deepeval"]["metrics"].keys()
            )
            metric_averages = {
                m: sum(
                    r["features"]["emotion_analyzer"]["deepeval"]["metrics"][m]["score"]
                    for r in em_deepeval_rows
                ) / len(em_deepeval_rows)
                for m in metric_names
            }
            final_average = (
                sum(r["features"]["emotion_analyzer"]["deepeval"]["final_score"] for r in em_deepeval_rows)
                / len(em_deepeval_rows)
            )

            lines.extend([
                "",
                "### LLM Judge (GEval)",
                "",
                f"- evaluated_cases: {len(em_deepeval_rows)}",
                f"- final_score_average: {final_average:.4f}",
                "",
                "#### Metric Averages",
                "",
            ])
            for m, avg in metric_averages.items():
                lines.append(f"- {m}: {avg:.4f}")

        lines.extend([
            "",
            "#### Case Results",
            "",
            "| case_id | top_emotions | score_sum | det | llm |",
            "| --- | --- | ---: | :---: | ---: |",
        ])
        for row, schema in zip(em_rows, schema_results):
            det_mark = "OK" if schema.get("passed") else "FAIL"
            top = ", ".join(schema.get("top_emotions", [])) if schema.get("passed") else "-"
            score_sum = schema.get("score_sum", "-") if schema.get("passed") else "-"
            deepeval = row.get("features", {}).get("emotion_analyzer", {}).get("deepeval")
            llm_val = f"{deepeval['final_score']:.4f}" if deepeval else "-"
            lines.append(f"| {row['case_id']} | {top} | {score_sum} | {det_mark} | {llm_val} |")

    wf_rows = [
        r for r in success_rows
        if r.get("features", {}).get("word_frequency_analyzer", {}).get("deterministic")
    ]
    if wf_rows:
        schema_results = [
            r["features"]["word_frequency_analyzer"]["deterministic"]["keywords_schema"]
            for r in wf_rows
        ]
        passed_count = sum(1 for s in schema_results if s.get("passed"))
        totals = [s["total_words_spoken"] for s in schema_results if s.get("passed") and "total_words_spoken" in s]
        avg_total = sum(totals) / len(totals) if totals else None

        lines.extend([
            "",
            "## word_frequency_analyzer",
            "",
            "### Deterministic",
            "",
            f"- keywords_schema: {passed_count} / {len(wf_rows)} passed",
        ])
        if avg_total is not None:
            lines.append(f"- avg_total_words_spoken: {avg_total:.1f}")

        lines.extend([
            "",
            "#### Case Results",
            "",
            "| case_id | total_words_spoken | top_words_count | passed |",
            "| --- | ---: | ---: | :---: |",
        ])
        for row, schema in zip(wf_rows, schema_results):
            if schema.get("passed"):
                lines.append(
                    f"| {row['case_id']} "
                    f"| {schema.get('total_words_spoken', '-')} "
                    f"| {schema.get('top_words_count', '-')} "
                    f"| OK |"
                )
            else:
                lines.append(f"| {row['case_id']} | - | - | FAIL |")

    (run_dir / "summary.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


_FEATURES = ("guide_generator", "development_analyzer", "word_frequency_analyzer", "emotion_analyzer")


def run(feature: Optional[str] = None) -> None:
    """
    DB의 모든 프로필을 케이스로 읽어 API로 실행하고,
    deterministic + LLM-as-judge 평가를 수행해 결과를 저장한다.

    Args:
        feature: 평가할 feature 이름. None이면 전체 실행.
    """
    run_guide = feature in (None, "guide_generator")
    run_dev = feature in (None, "development_analyzer")
    run_wf = feature in (None, "word_frequency_analyzer")
    run_emotion = feature in (None, "emotion_analyzer")

    if run_guide or run_emotion:
        validate_gms_key()

    folder_label = feature if feature else "all"
    run_dir = REPORTS_DIR / f"{datetime.now().strftime('%Y%m%d_%H%M%S')}_{folder_label}"
    run_dir.mkdir(parents=True)

    with CASES_PATH.open("r", encoding="utf-8") as f:
        cases = json.load(f)

    from app.main import app

    client = TestClient(app)
    metrics = build_geval_metrics() if run_guide else []
    emotion_metrics = build_emotion_geval_metrics() if run_emotion else []

    raw_results = []
    all_results = []

    label = f"[{feature}]" if feature else "[all]"
    print(f"{label} Loaded {len(cases)} cases from {CASES_PATH}")

    for index, case in enumerate(cases):
        request_body = case["request"]
        case_id = f"case-{index + 1}"
        started_at = time.perf_counter()

        try:
            features_result: Dict[str, Any] = {}

            if run_guide:
                response = call_report_api(client, request_body)
                elapsed_ms = int((time.perf_counter() - started_at) * 1000)
                common = run_common_checks(response, elapsed_ms)

                guide_det = run_guide_generator_checks(response)
                guide_deepeval = score_case(case, response, metrics)
                features_result["guide_generator"] = {
                    "deterministic": guide_det,
                    "deepeval": guide_deepeval,
                }
                if run_dev:
                    features_result["development_analyzer"] = {
                        "deterministic": run_development_analyzer_checks(response),
                    }
                if run_wf:
                    features_result["word_frequency_analyzer"] = {
                        "deterministic": run_word_frequency_checks(response),
                    }
                if run_emotion:
                    features_result["emotion_analyzer"] = {
                        "deterministic": run_emotion_analyzer_checks(response),
                        "deepeval": score_emotion_case(case, response, emotion_metrics),
                    }
                raw_response = response
            elif run_dev:
                eval_response, raw_response = compute_development_direct(request_body)
                elapsed_ms = int((time.perf_counter() - started_at) * 1000)
                common = run_common_checks(eval_response, elapsed_ms, skip_schema=True)
                features_result["development_analyzer"] = {
                    "deterministic": run_development_analyzer_checks(eval_response),
                }
            elif run_emotion:
                eval_response, raw_response = compute_emotion_direct(request_body)
                elapsed_ms = int((time.perf_counter() - started_at) * 1000)
                common = run_common_checks(eval_response, elapsed_ms, skip_schema=True)
                features_result["emotion_analyzer"] = {
                    "deterministic": run_emotion_analyzer_checks(eval_response),
                    "deepeval": score_emotion_case(case, raw_response, emotion_metrics),
                }
            else:
                eval_response, raw_response = compute_word_frequency_direct(request_body)
                elapsed_ms = int((time.perf_counter() - started_at) * 1000)
                common = run_common_checks(eval_response, elapsed_ms, skip_schema=True)
                features_result["word_frequency_analyzer"] = {
                    "deterministic": run_word_frequency_checks(eval_response),
                }

            raw_results.append({
                "case_id": case_id,
                "request": request_body,
                "response": raw_response,
                "measured_latency_ms": elapsed_ms,
                "success": True,
            })
            all_results.append({
                "case_id": case_id,
                "success": True,
                "common": common,
                "features": features_result,
            })

            guide_info = ""
            if run_guide:
                gd = features_result["guide_generator"]
                guide_info = (
                    f"det={'OK' if gd['deterministic']['passed'] else 'FAIL'} "
                    f"llm={gd['deepeval']['final_score']:.4f} "
                )
            elif run_emotion and not run_guide:
                ea = features_result.get("emotion_analyzer", {})
                det = ea.get("deterministic", {})
                if det.get("passed"):
                    guide_info = "det=OK "
                else:
                    reason = det.get("emotion_state_schema", {}).get("reason", "unknown")
                    guide_info = f"det=FAIL({reason}) "
            print(f"[PASS] {case_id} {guide_info}({elapsed_ms}ms)")

        except Exception as e:
            elapsed_ms = int((time.perf_counter() - started_at) * 1000)

            raw_results.append({
                "case_id": case_id,
                "request": request_body,
                "error": str(e),
                "measured_latency_ms": elapsed_ms,
                "success": False,
            })
            all_results.append({
                "case_id": case_id,
                "success": False,
                "error": str(e),
            })

            print(f"[FAIL] {case_id} - {e}")

    with (run_dir / "raw_results.json").open("w", encoding="utf-8") as f:
        json.dump(raw_results, f, ensure_ascii=False, indent=2, default=str)

    with (run_dir / "eval_results.json").open("w", encoding="utf-8") as f:
        json.dump(all_results, f, ensure_ascii=False, indent=2)

    write_summary_csv(all_results, run_dir)
    write_summary_md(all_results, run_dir)

    print(f"Saved results to: {run_dir}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="report_service eval runner")
    parser.add_argument(
        "--feature",
        choices=_FEATURES,
        default=None,
        help="평가할 feature (미지정 시 전체 실행)",
    )
    args = parser.parse_args()
    run(feature=args.feature)
