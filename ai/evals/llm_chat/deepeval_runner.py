import csv
import argparse
import json
import re
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

from deepeval.test_case import LLMTestCase

AI_ROOT = Path(__file__).resolve().parents[2]
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))

from app.core.config import settings
from evals.llm_chat.deepeval_metrics import (
    aggregate_final_score_v2,
    build_geval_metrics,
    compact_eval_context,
)


BASE_DIR = Path(__file__).resolve().parent
REPORTS_DIR = BASE_DIR / "reports"
LLM_RESPONSE_DIR = BASE_DIR / "llm_response"
RESULT_VARIANTS = {
    "current": "current.json",
    "no_rag": "no_rag.json",
    "rough_prompt": "rough_prompt.json",
    "basic_prompt": "basic_prompt.json",
}
REPORTS_DIR.mkdir(exist_ok=True)
METRIC_MEASURE_RETRY_COUNT = 2


def find_latest_llm_response_dir() -> Path:
    candidates = sorted(
        [path for path in LLM_RESPONSE_DIR.iterdir() if path.is_dir()],
        key=lambda path: path.stat().st_mtime,
        reverse=True,
    )
    if not candidates:
        raise FileNotFoundError(
            f"No LLM response result directories found in {LLM_RESPONSE_DIR}. "
            "Run `python -m evals.llm_chat.runner` first."
        )
    return candidates[0]


def build_report_dir_for_llm_response(input_dir: Path) -> Path:
    match = re.fullmatch(r"llm_results_(\d{8}_v\d+)", input_dir.name)
    report_name = match.group(1) if match else input_dir.name
    return create_unique_report_dir(REPORTS_DIR / report_name)


def create_unique_report_dir(base_report_dir: Path) -> Path:
    report_dir = base_report_dir
    suffix = 1
    while report_dir.exists():
        report_dir = base_report_dir.with_name(f"{base_report_dir.name} ({suffix})")
        suffix += 1
    report_dir.mkdir(parents=True)
    return report_dir


def load_llm_response_payload(input_path: Path) -> dict[str, Any]:
    with input_path.open("r", encoding="utf-8") as f:
        return json.load(f)


def load_variant_payloads(input_dir: Path) -> dict[str, dict[str, Any]]:
    payloads = {}
    for variant_name, file_name in RESULT_VARIANTS.items():
        input_path = input_dir / file_name
        if not input_path.exists():
            raise FileNotFoundError(f"Missing LLM response file for {variant_name}: {input_path}")
        payloads[variant_name] = load_llm_response_payload(input_path)
    return payloads


def build_llm_input_text(row: dict[str, Any]) -> str:
    return json.dumps(
        {"messages": row["llm_input"]["messages"]},
        ensure_ascii=False,
    )


def build_llm_output_result_text(row: dict[str, Any]) -> str:
    return json.dumps(row["llm_output"]["result"], ensure_ascii=False)


def build_context(row: dict[str, Any], metric_name: str | None = None) -> list[str]:
    if metric_name is not None:
        return [
            f"compact_eval_context: {compact_eval_context(row, metric_name)}",
            f"llm_output_result: {build_llm_output_result_text(row)}",
        ]

    return [
        (
            "canonical_eval_context: "
            f"{json.dumps(row['canonical_eval_context'], ensure_ascii=False)}"
        ),
        f"llm_output_result: {build_llm_output_result_text(row)}",
        (
            "variant_generation_llm_input_for_reference_only: "
            f"{build_llm_input_text(row)}"
        ),
    ]


def build_test_case(row: dict[str, Any], metric_name: str | None = None) -> LLMTestCase:
    compact_context = (
        compact_eval_context(row, metric_name)
        if metric_name is not None
        else json.dumps(row["canonical_eval_context"], ensure_ascii=False)
    )
    return LLMTestCase(
        input=json.dumps(
            {
                "canonical_eval_context": compact_context,
            },
            ensure_ascii=False,
        ),
        actual_output=row["llm_output"]["result"]["text"],
        context=build_context(row, metric_name),
    )


def measure_metric_with_retry(metric: Any, test_case: LLMTestCase) -> None:
    last_error: Exception | None = None

    for attempt in range(1, METRIC_MEASURE_RETRY_COUNT + 1):
        try:
            metric.measure(test_case)
            return
        except Exception as exc:
            last_error = exc
            print(
                f"[WARN] metric retry {attempt}/{METRIC_MEASURE_RETRY_COUNT} "
                f"failed - metric={metric.name} error={exc}"
            )

    assert last_error is not None
    raise last_error


def score_case(row: dict[str, Any], metrics: list[Any]) -> dict[str, Any]:
    metric_results = {}

    for metric in metrics:
        test_case = build_test_case(row, metric.name)
        measure_metric_with_retry(metric, test_case)
        metric_results[metric.name] = {
            "score": round(float(metric.score), 4),
            "reason": metric.reason,
            "success": bool(metric.success),
        }

    final_score, passed, failed_metrics = aggregate_final_score_v2(
        {
            metric_name: metric_result["score"]
            for metric_name, metric_result in metric_results.items()
        }
    )

    return {
        "case_id": row["case_id"],
        "variant": row.get("variant"),
        "passed": passed,
        "final_score": final_score,
        "failed_metrics": failed_metrics,
        "metrics": metric_results,
    }


def build_metric_averages(results: list[dict[str, Any]], metric_names: list[str]) -> dict[str, float]:
    return {
        metric_name: round(
            sum(row["metrics"][metric_name]["score"] for row in results) / len(results),
            4,
        )
        for metric_name in metric_names
    }


def build_report_payload(
    *,
    llm_response_path: Path,
    variant: str,
    results: list[dict[str, Any]],
    metric_names: list[str],
) -> dict[str, Any]:
    if not results:
        return {
            "generated_at": datetime.now().isoformat(),
            "source": {
                "variant": variant,
                "llm_response_path": str(llm_response_path),
            },
            "summary": {
                "evaluated_cases": 0,
                "passed_cases": 0,
                "failed_cases": 0,
                "pass_rate": 0,
                "final_score_average": 0,
                "metric_averages": {},
            },
            "results": [],
        }

    passed_cases = sum(1 for row in results if row["passed"])
    return {
        "generated_at": datetime.now().isoformat(),
        "source": {
            "variant": variant,
            "llm_response_path": str(llm_response_path),
        },
        "summary": {
            "evaluated_cases": len(results),
            "passed_cases": passed_cases,
            "failed_cases": len(results) - passed_cases,
            "pass_rate": round(passed_cases / len(results), 4),
            "final_score_average": round(
                sum(row["final_score"] for row in results) / len(results),
                4,
            ),
            "metric_averages": build_metric_averages(results, metric_names),
        },
        "results": results,
    }


def create_summary_csv(output_path: Path, metric_names: list[str]) -> None:
    with output_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["case_id", "variant", *metric_names, "final_score", "passed", "failed_metrics"])


def append_summary_csv_row(output_path: Path, row: dict[str, Any], metric_names: list[str]) -> None:
    with output_path.open("a", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow([
            row["case_id"],
            row["variant"],
            *[row["metrics"][metric_name]["score"] for metric_name in metric_names],
            row["final_score"],
            row["passed"],
            ", ".join(row["failed_metrics"]),
        ])


def write_summary_md(
    *,
    results: list[dict[str, Any]],
    variant: str,
    metric_names: list[str],
    output_path: Path,
) -> None:
    if not results:
        output_path.write_text(
            f"# LLM Chat DeepEval Summary - {variant}\n\n- evaluated_cases: 0\n",
            encoding="utf-8",
        )
        return

    metric_averages = build_metric_averages(results, metric_names)
    final_average = sum(row["final_score"] for row in results) / len(results)

    lines = [
        f"# LLM Chat DeepEval Summary - {variant}",
        "",
        f"- evaluated_cases: {len(results)}",
        f"- passed_cases: {sum(1 for row in results if row['passed'])}",
        f"- final_score_average: {final_average:.4f}",
        "",
        "## Metric Averages",
        "",
    ]
    for metric_name in metric_names:
        lines.append(f"- {metric_name}: {metric_averages[metric_name]:.4f}")

    lines.extend([
        "",
        "## Case Scores",
        "",
        "| case_id | passed | final_score | failed_metrics |",
        "| --- | --- | ---: | --- |",
    ])
    for row in results:
        failed_metrics = ", ".join(row["failed_metrics"])
        lines.append(
            f"| {row['case_id']} | {row['passed']} | {row['final_score']:.4f} | {failed_metrics} |"
        )

    output_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def write_deepeval_results_json(
    *,
    llm_response_path: Path,
    variant: str,
    results: list[dict[str, Any]],
    metric_names: list[str],
    output_path: Path,
) -> None:
    report_payload = build_report_payload(
        llm_response_path=llm_response_path,
        variant=variant,
        results=results,
        metric_names=metric_names,
    )
    output_path.write_text(
        json.dumps(report_payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def create_variant_report_files(report_dir: Path, metric_names: list[str]) -> dict[str, dict[str, Path]]:
    report_paths = {}
    for variant_name in RESULT_VARIANTS:
        variant_dir = report_dir / variant_name
        variant_dir.mkdir(parents=True)
        report_paths[variant_name] = {
            "deepeval_results": variant_dir / "deepeval_results.json",
            "summary_csv": variant_dir / "summary.csv",
            "summary_md": variant_dir / "summary.md",
        }
        report_paths[variant_name]["deepeval_results"].write_text("", encoding="utf-8")
        report_paths[variant_name]["summary_md"].write_text("", encoding="utf-8")
        create_summary_csv(report_paths[variant_name]["summary_csv"], metric_names)
    return report_paths


def get_case_count(payloads: dict[str, dict[str, Any]]) -> int:
    return max(len(payload["results"]) for payload in payloads.values())


def run() -> None:
    parser = argparse.ArgumentParser(description="Run DeepEval for llm_chat LLM response results.")
    parser.add_argument("--input-dir", type=Path, default=None, help="LLM response directory to evaluate.")
    args = parser.parse_args()

    if not settings.gms_key:
        raise RuntimeError("GMS_KEY is empty. Set GMS_KEY in .env before running DeepEval.")

    llm_response_dir = args.input_dir or find_latest_llm_response_dir()
    payloads = load_variant_payloads(llm_response_dir)
    metrics = build_geval_metrics()
    metric_names = [metric.name for metric in metrics]
    report_dir = build_report_dir_for_llm_response(llm_response_dir)
    report_paths = create_variant_report_files(report_dir, metric_names)
    deepeval_results = {variant_name: [] for variant_name in RESULT_VARIANTS}

    print(f"Loaded latest LLM response directory from: {llm_response_dir}")
    print(f"Created report directory: {report_dir}")

    for case_index in range(get_case_count(payloads)):
        for variant_name, file_name in RESULT_VARIANTS.items():
            rows = payloads[variant_name]["results"]
            if case_index >= len(rows):
                continue

            row = rows[case_index]
            if not row.get("success"):
                print(f"[SKIP:{variant_name}] {row.get('case_id')} - LLM response generation failed")
                continue

            result = score_case(row, metrics)
            deepeval_results[variant_name].append(result)
            append_summary_csv_row(
                report_paths[variant_name]["summary_csv"],
                result,
                metric_names,
            )
            print(
                f"[DEEPEVAL:{variant_name}] "
                f"{row['case_id']} final_score={result['final_score']:.4f}"
            )

    for variant_name, file_name in RESULT_VARIANTS.items():
        write_deepeval_results_json(
            llm_response_path=llm_response_dir / file_name,
            variant=variant_name,
            results=deepeval_results[variant_name],
            metric_names=metric_names,
            output_path=report_paths[variant_name]["deepeval_results"],
        )
        write_summary_md(
            results=deepeval_results[variant_name],
            variant=variant_name,
            metric_names=metric_names,
            output_path=report_paths[variant_name]["summary_md"],
        )

    print(f"Saved DeepEval reports to: {report_dir}")


if __name__ == "__main__":
    run()
