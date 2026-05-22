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


MEMORY_DEMAND_PATTERN = re.compile(
    r"기억|처음|전에|지난|저번|어제|그때|요즘|좋아한다고|좋아했던|말했었|했던|있었던|"
    r"뭐였|뭐 했|무슨 놀이|어떻게 하라고|어떻게 말|이름 뭐|역할|"
    r"remember|last time|before",
    re.IGNORECASE,
)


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
            f"compact_oracle_eval_context: {compact_eval_context(row, metric_name)}",
            f"llm_output_result: {build_llm_output_result_text(row)}",
        ]

    return [
        (
            "oracle_eval_context: "
            f"{json.dumps(row.get('oracle_eval_context') or row['canonical_eval_context'], ensure_ascii=False)}"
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
        else json.dumps(row.get("oracle_eval_context") or row["canonical_eval_context"], ensure_ascii=False)
    )
    return LLMTestCase(
        input=json.dumps(
            {
                "oracle_eval_context": compact_context,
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
    context_stats = build_context_stats(row)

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
        "context_stats": context_stats,
        "case_features": build_case_features(row, context_stats),
        "metrics": metric_results,
    }


def build_case_features(row: dict[str, Any], context_stats: dict[str, int]) -> dict[str, Any]:
    oracle_context = row.get("oracle_eval_context") or row.get("canonical_eval_context") or {}
    user_text = str(oracle_context.get("user_text") or "")
    return {
        "user_text": user_text,
        "is_memory_demanding": bool(MEMORY_DEMAND_PATTERN.search(user_text)),
        "has_oracle_vector_rag": context_stats["oracle_retrieved_relevant_message_count"] > 0,
        "has_model_visible_vector_rag": (
            context_stats["model_visible_retrieved_relevant_message_count"] > 0
        ),
        "has_oracle_recent_sessions": context_stats["oracle_recent_chat_session_count"] > 0,
    }


def build_context_stats(row: dict[str, Any]) -> dict[str, int]:
    oracle_context = row.get("oracle_eval_context") or row.get("canonical_eval_context") or {}
    model_context = row.get("model_visible_context") or row.get("input_context") or {}
    return {
        "oracle_retrieved_relevant_message_count": len(
            oracle_context.get("retrieved_relevant_messages") or []
        ),
        "oracle_recent_chat_session_count": len(
            oracle_context.get("recent_chat_sessions") or []
        ),
        "model_visible_retrieved_relevant_message_count": len(
            model_context.get("retrieved_relevant_messages") or []
        ),
        "model_visible_recent_chat_session_count": len(
            model_context.get("recent_chat_sessions") or []
        ),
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
            "context_stats": build_average_context_stats(results),
        },
        "results": results,
    }


def build_average_context_stats(results: list[dict[str, Any]]) -> dict[str, float]:
    stat_names = [
        "oracle_retrieved_relevant_message_count",
        "oracle_recent_chat_session_count",
        "model_visible_retrieved_relevant_message_count",
        "model_visible_recent_chat_session_count",
    ]
    return {
        name: round(
            sum(row.get("context_stats", {}).get(name, 0) for row in results) / len(results),
            4,
        )
        for name in stat_names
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
    context_stats = build_average_context_stats(results)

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
        "## Context Stats",
        "",
    ])
    for stat_name, stat_value in context_stats.items():
        lines.append(f"- {stat_name}: {stat_value:.4f}")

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


def build_variant_index(results: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    return {row["case_id"]: row for row in results}


def build_pairwise_comparison(
    *,
    baseline_variant: str,
    challenger_variant: str,
    baseline_results: list[dict[str, Any]],
    challenger_results: list[dict[str, Any]],
    metric_names: list[str],
) -> dict[str, Any]:
    baseline_by_case = build_variant_index(baseline_results)
    challenger_by_case = build_variant_index(challenger_results)
    common_case_ids = sorted(set(baseline_by_case) & set(challenger_by_case))
    rows = [
        build_pairwise_case_row(
            baseline=baseline_by_case[case_id],
            challenger=challenger_by_case[case_id],
            metric_names=metric_names,
        )
        for case_id in common_case_ids
    ]

    subsets = {
        "all": rows,
        "oracle_vector_rag_available": [
            row for row in rows if row["features"]["has_oracle_vector_rag"]
        ],
        "model_vector_rag_visible_to_baseline": [
            row for row in rows if row["features"]["baseline_has_model_visible_vector_rag"]
        ],
        "memory_demanding": [
            row for row in rows if row["features"]["is_memory_demanding"]
        ],
        "memory_demanding_with_vector_rag": [
            row
            for row in rows
            if row["features"]["is_memory_demanding"]
            and row["features"]["has_oracle_vector_rag"]
        ],
    }

    return {
        "generated_at": datetime.now().isoformat(),
        "baseline_variant": baseline_variant,
        "challenger_variant": challenger_variant,
        "summary": {
            subset_name: summarize_pairwise_subset(subset_rows, metric_names)
            for subset_name, subset_rows in subsets.items()
        },
        "case_deltas": rows,
    }


def build_pairwise_case_row(
    *,
    baseline: dict[str, Any],
    challenger: dict[str, Any],
    metric_names: list[str],
) -> dict[str, Any]:
    metric_deltas = {
        metric_name: round(
            baseline["metrics"][metric_name]["score"]
            - challenger["metrics"][metric_name]["score"],
            4,
        )
        for metric_name in metric_names
    }
    baseline_features = baseline.get("case_features", {})
    challenger_features = challenger.get("case_features", {})
    return {
        "case_id": baseline["case_id"],
        "final_score_delta": round(baseline["final_score"] - challenger["final_score"], 4),
        "baseline_final_score": baseline["final_score"],
        "challenger_final_score": challenger["final_score"],
        "metric_deltas": metric_deltas,
        "features": {
            "user_text": baseline_features.get("user_text") or challenger_features.get("user_text"),
            "is_memory_demanding": bool(
                baseline_features.get("is_memory_demanding")
                or challenger_features.get("is_memory_demanding")
            ),
            "has_oracle_vector_rag": bool(
                baseline_features.get("has_oracle_vector_rag")
                or challenger_features.get("has_oracle_vector_rag")
            ),
            "baseline_has_model_visible_vector_rag": bool(
                baseline_features.get("has_model_visible_vector_rag")
            ),
            "challenger_has_model_visible_vector_rag": bool(
                challenger_features.get("has_model_visible_vector_rag")
            ),
            "has_oracle_recent_sessions": bool(
                baseline_features.get("has_oracle_recent_sessions")
                or challenger_features.get("has_oracle_recent_sessions")
            ),
        },
    }


def summarize_pairwise_subset(
    rows: list[dict[str, Any]],
    metric_names: list[str],
) -> dict[str, Any]:
    if not rows:
        return {
            "case_count": 0,
            "average_final_score_delta": 0,
            "baseline_wins": 0,
            "challenger_wins": 0,
            "ties": 0,
            "average_metric_deltas": {metric_name: 0 for metric_name in metric_names},
        }

    return {
        "case_count": len(rows),
        "average_final_score_delta": round(
            sum(row["final_score_delta"] for row in rows) / len(rows),
            4,
        ),
        "baseline_wins": sum(1 for row in rows if row["final_score_delta"] > 0),
        "challenger_wins": sum(1 for row in rows if row["final_score_delta"] < 0),
        "ties": sum(1 for row in rows if row["final_score_delta"] == 0),
        "average_metric_deltas": {
            metric_name: round(
                sum(row["metric_deltas"][metric_name] for row in rows) / len(rows),
                4,
            )
            for metric_name in metric_names
        },
    }


def write_pairwise_comparison_json(
    *,
    comparison: dict[str, Any],
    output_path: Path,
) -> None:
    output_path.write_text(
        json.dumps(comparison, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


def write_pairwise_comparison_md(
    *,
    comparison: dict[str, Any],
    output_path: Path,
) -> None:
    baseline = comparison["baseline_variant"]
    challenger = comparison["challenger_variant"]
    lines = [
        f"# LLM Chat Pairwise Comparison - {baseline} vs {challenger}",
        "",
        "Positive deltas mean the baseline scored higher.",
        "",
        "## Subset Summary",
        "",
        "| subset | cases | final_delta | baseline_wins | challenger_wins | memory_grounding_delta | memory_specificity_delta | latest_delta |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for subset_name, summary in comparison["summary"].items():
        metric_deltas = summary["average_metric_deltas"]
        lines.append(
            "| "
            f"{subset_name} | "
            f"{summary['case_count']} | "
            f"{summary['average_final_score_delta']:.4f} | "
            f"{summary['baseline_wins']} | "
            f"{summary['challenger_wins']} | "
            f"{metric_deltas.get('memory_grounding', 0):.4f} | "
            f"{metric_deltas.get('memory_specificity', 0):.4f} | "
            f"{metric_deltas.get('latest_input_alignment', 0):.4f} |"
        )

    lines.extend([
        "",
        "## Largest Baseline Wins",
        "",
        "| case_id | final_delta | memory_grounding_delta | memory_specificity_delta | user_text |",
        "| --- | ---: | ---: | ---: | --- |",
    ])
    for row in sorted(
        comparison["case_deltas"],
        key=lambda item: item["final_score_delta"],
        reverse=True,
    )[:15]:
        lines.append(format_pairwise_case_table_row(row))

    lines.extend([
        "",
        "## Largest Challenger Wins",
        "",
        "| case_id | final_delta | memory_grounding_delta | memory_specificity_delta | user_text |",
        "| --- | ---: | ---: | ---: | --- |",
    ])
    for row in sorted(
        comparison["case_deltas"],
        key=lambda item: item["final_score_delta"],
    )[:15]:
        lines.append(format_pairwise_case_table_row(row))

    output_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def format_pairwise_case_table_row(row: dict[str, Any]) -> str:
    user_text = str(row["features"].get("user_text") or "").replace("|", "\\|")
    return (
        "| "
        f"{row['case_id']} | "
        f"{row['final_score_delta']:.4f} | "
        f"{row['metric_deltas'].get('memory_grounding', 0):.4f} | "
        f"{row['metric_deltas'].get('memory_specificity', 0):.4f} | "
        f"{user_text} |"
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

    write_pairwise_reports(
        report_dir=report_dir,
        deepeval_results=deepeval_results,
        metric_names=metric_names,
    )

    print(f"Saved DeepEval reports to: {report_dir}")


def write_pairwise_reports(
    *,
    report_dir: Path,
    deepeval_results: dict[str, list[dict[str, Any]]],
    metric_names: list[str],
) -> None:
    comparisons = [
        ("current", "no_rag"),
        ("current", "rough_prompt"),
        ("current", "basic_prompt"),
    ]
    for baseline_variant, challenger_variant in comparisons:
        comparison = build_pairwise_comparison(
            baseline_variant=baseline_variant,
            challenger_variant=challenger_variant,
            baseline_results=deepeval_results[baseline_variant],
            challenger_results=deepeval_results[challenger_variant],
            metric_names=metric_names,
        )
        output_stem = f"{baseline_variant}_vs_{challenger_variant}"
        write_pairwise_comparison_json(
            comparison=comparison,
            output_path=report_dir / f"{output_stem}.json",
        )
        write_pairwise_comparison_md(
            comparison=comparison,
            output_path=report_dir / f"{output_stem}.md",
        )


if __name__ == "__main__":
    run()
