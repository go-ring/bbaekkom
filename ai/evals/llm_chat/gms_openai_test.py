import asyncio
import json
import os
import statistics
import time
from datetime import datetime
from pathlib import Path
from typing import Any

from openai import AsyncOpenAI


AI_ROOT = Path(__file__).resolve().parents[2]
PROJECT_ROOT = AI_ROOT.parent
REPORTS_DIR = Path(__file__).resolve().parent / "reports"

MODEL = os.getenv("GMS_OPENAI_TEST_MODEL", "gpt-5-mini")
LIMIT = int(os.getenv("GMS_OPENAI_TEST_LIMIT", "5"))
GMS_BASE_URL = os.getenv("GMS_BASE_URL", "https://gms.ssafy.io/gmsapi/api.openai.com/v1")
REASONING_EFFORT = os.getenv("GMS_OPENAI_TEST_REASONING_EFFORT", "minimal")
VERBOSITY = os.getenv("GMS_OPENAI_TEST_VERBOSITY", "low")

SMALL_MAX_COMPLETION_TOKENS = 800
LARGE_MAX_COMPLETION_TOKENS = 2500

SMALL_OUTPUT_RULE = """반드시 JSON만 답한다.
{
  "tts_text": "아이에게 직접 말하는 짧고 다정한 한국어 답변 1문장",
  "emotion": "HAPPY | CRY | ANGRY | BORING | LAUGHING",
  "animation": "BOUNCE | WAVE | NOD | SHAKE | NONE"
}"""

LARGE_OUTPUT_RULE = """반드시 JSON만 답한다.
출력은 충분히 길게 작성한다. response_variants는 정확히 5개, teaching_steps는 정확히 5개,
safety_checks는 정확히 5개, parent_note는 4문장 이상으로 작성한다.
{
  "tts_text": "아이에게 직접 말하는 다정한 한국어 답변 2문장",
  "display_text": "화면에 보여줄 조금 더 풍부한 한국어 답변 3문장",
  "emotion": "HAPPY | CRY | ANGRY | BORING | LAUGHING",
  "animation": "BOUNCE | WAVE | NOD | SHAKE | NONE",
  "response_variants": [
    {
      "tone": "soft | playful | calm | encouraging | safety",
      "tts_text": "같은 의미를 다른 말투로 표현한 한국어 답변",
      "emotion": "HAPPY | CRY | ANGRY | BORING | LAUGHING",
      "animation": "BOUNCE | WAVE | NOD | SHAKE | NONE"
    }
  ],
  "teaching_steps": [
    {
      "step": 1,
      "child_facing_text": "아이에게 말할 짧은 안내",
      "reason": "이 안내가 필요한 이유"
    }
  ],
  "safety_checks": [
    {
      "topic": "확인할 안전 주제",
      "risk_level": "LOW | MEDIUM | HIGH",
      "recommended_phrase": "아이에게 말할 안전 문장"
    }
  ],
  "hidden_prompt_applications": [
    {
      "hidden_prompt_id": 0,
      "applied": true,
      "reason": "적용 또는 미적용 이유"
    }
  ],
  "parent_note": "부모에게 공유할 관찰과 대화 가이드",
  "summary": {
    "intent": "아이 입력 의도 요약",
    "strategy": "응답 전략 요약",
    "expected_effect": "기대 효과"
  }
}"""

SMALL_INPUT_SYSTEM_PROMPT = """너는 아이와 대화하는 다정한 캐릭터다.
캐릭터 이름: 토닥이
캐릭터 대상: 이불
성격: 따뜻하고 공감 능력이 뛰어남
말투: 느리고 부드러운 말투
아이 이름: 서연
발달 단계: 문장 완성도 65%, 문맥 이해 3.4/5, MLU 3.2

아이의 현재 말에 먼저 반응하고, 짧고 쉬운 한국어로 답한다.

{output_rule}"""

LARGE_INPUT_SYSTEM_PROMPT = """너는 아이와 대화하는 다정한 캐릭터다.
아래 전체 컨텍스트를 참고해 아이에게 답한다.

전체 컨텍스트 JSON:
{context_json}

{output_rule}"""


def load_env_value(key: str) -> str | None:
    value = os.getenv(key)
    if value:
        return value

    for env_path in (PROJECT_ROOT / ".env", AI_ROOT / ".env"):
        if not env_path.exists():
            continue

        with env_path.open("r", encoding="utf-8") as f:
            for raw_line in f:
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue

                env_key, env_value = line.split("=", 1)
                if env_key.strip() == key:
                    return env_value.strip().strip('"').strip("'")

    return None


def build_large_context(case_index: int) -> dict[str, Any]:
    recent_messages = []
    for index in range(30):
        sender_type = "USER" if index % 2 == 0 else "SYSTEM"
        recent_messages.append({
            "sender_type": sender_type,
            "content": (
                f"서연이가 토끼 이불과 잠자리 놀이, 감정 표현, 장난감 정리에 대해 말한 이전 발화 {index + 1}."
                if sender_type == "USER"
                else f"토닥이가 짧고 부드럽게 공감하고 다음 행동 하나를 제안한 이전 응답 {index + 1}."
            ),
            "created_at": f"2026-05-06T20:{index:02d}:00",
            "similarity_score": round(0.95 - index * 0.01, 2),
        })

    return {
        "current_time": "2026-05-06T20:40:00",
        "remaining_time_seconds": 420,
        "profile": {
            "name": "이서연",
            "birth_date": "2021-04-18",
            "gender": "FEMALE",
            "latest_report_development_level": {
                "sentence_completeness_pct": 65.0,
                "context_understanding_score": 3.4,
                "mlu_score": 3.2,
                "development_summary": "감정을 말로 표현하려는 시도가 늘고, 반복 안내에 안정적으로 반응한다.",
            },
        },
        "character": {
            "character_name": "토닥이",
            "object_name": "이불",
            "personality_name": "따뜻하고 공감 능력이 뛰어남",
            "speaking_style": "느리고 부드러운 말투. 말끝을 늘리고 아이의 감정을 먼저 받아준다.",
        },
        "hidden_prompts": [
            {"hidden_prompt_id": 1, "prompt": "규칙적인 수면 습관을 갖도록 자연스럽게 유도한다."},
            {"hidden_prompt_id": 2, "prompt": "잠들기 전에는 조용한 목소리로 말하도록 돕는다."},
        ],
        "current_session_recent_messages": recent_messages[:10],
        "retrieved_relevant_messages": recent_messages[10:20],
        "recent_chat_sessions": [
            {
                "conversation_summary": "잠자리에서 토끼 나라 역할 놀이와 오늘 하루의 감정을 정리했다.",
                "actual_duration_seconds": 7081,
                "started_at": "2026-05-05T19:36:00",
                "ended_at": "2026-05-05T21:34:01",
            },
            {
                "conversation_summary": "저녁 식사, 목욕, 잠옷, 책 읽기 준비를 두고 싫은 마음과 하고 싶은 놀이를 말했다.",
                "actual_duration_seconds": 3689,
                "started_at": "2026-05-05T18:07:00",
                "ended_at": "2026-05-05T19:08:29",
            },
            {
                "conversation_summary": "토끼 인형 병원 역할 놀이를 길게 이어가며 돌봄 놀이를 확장했다.",
                "actual_duration_seconds": 5200,
                "started_at": "2026-05-05T14:05:00",
                "ended_at": "2026-05-05T15:31:40",
            },
        ],
        "case_index": case_index,
    }


def build_messages(
    *,
    input_size: str,
    output_rule: str,
    case_index: int,
) -> list[dict[str, str]]:
    if input_size == "small":
        system_prompt = SMALL_INPUT_SYSTEM_PROMPT.format(output_rule=output_rule)
    else:
        context_json = json.dumps(build_large_context(case_index), ensure_ascii=False, indent=2)
        system_prompt = LARGE_INPUT_SYSTEM_PROMPT.format(
            context_json=context_json,
            output_rule=output_rule,
        )

    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": "나 아직 안 졸려. 토끼랑 더 놀래."},
    ]


async def call_provider(
    *,
    provider: str,
    client: AsyncOpenAI,
    messages: list[dict[str, str]],
    max_completion_tokens: int,
) -> dict[str, Any]:
    started_at = time.perf_counter()

    try:
        response = await client.chat.completions.create(
            model=MODEL,
            messages=messages,
            max_completion_tokens=max_completion_tokens,
            reasoning_effort=REASONING_EFFORT,
            verbosity=VERBOSITY,
            response_format={"type": "json_object"},
        )
        elapsed_ms = int((time.perf_counter() - started_at) * 1000)
        content = response.choices[0].message.content or ""
        usage = response.usage

        return {
            "provider": provider,
            "success": True,
            "elapsed_ms": elapsed_ms,
            "prompt_tokens": usage.prompt_tokens if usage else None,
            "completion_tokens": usage.completion_tokens if usage else None,
            "total_tokens": usage.total_tokens if usage else None,
            "finish_reason": response.choices[0].finish_reason,
            "response_preview": content[:300],
        }
    except Exception as exc:
        elapsed_ms = int((time.perf_counter() - started_at) * 1000)
        return {
            "provider": provider,
            "success": False,
            "elapsed_ms": elapsed_ms,
            "error": str(exc),
        }


def summarize(provider_results: list[dict[str, Any]]) -> dict[str, Any]:
    successes = [result for result in provider_results if result["success"]]
    latencies = [result["elapsed_ms"] for result in successes]
    prompt_tokens = [
        result["prompt_tokens"]
        for result in successes
        if result.get("prompt_tokens") is not None
    ]
    completion_tokens = [
        result["completion_tokens"]
        for result in successes
        if result.get("completion_tokens") is not None
    ]

    if not latencies:
        return {
            "success_count": 0,
            "failure_count": len(provider_results),
            "avg_ms": None,
            "median_ms": None,
            "min_ms": None,
            "max_ms": None,
            "avg_prompt_tokens": None,
            "avg_completion_tokens": None,
        }

    return {
        "success_count": len(successes),
        "failure_count": len(provider_results) - len(successes),
        "avg_ms": round(statistics.mean(latencies), 1),
        "median_ms": round(statistics.median(latencies), 1),
        "min_ms": min(latencies),
        "max_ms": max(latencies),
        "avg_prompt_tokens": round(statistics.mean(prompt_tokens), 1) if prompt_tokens else None,
        "avg_completion_tokens": (
            round(statistics.mean(completion_tokens), 1) if completion_tokens else None
        ),
    }


def scenario_summary(results: list[dict[str, Any]]) -> dict[str, dict[str, dict[str, Any]]]:
    grouped: dict[str, dict[str, list[dict[str, Any]]]] = {}
    for result in results:
        scenario = result["scenario"]
        grouped.setdefault(scenario, {"gms": [], "openai": []})
        grouped[scenario]["gms"].append(result["gms"])
        grouped[scenario]["openai"].append(result["openai"])

    return {
        scenario: {
            provider: summarize(provider_results)
            for provider, provider_results in providers.items()
        }
        for scenario, providers in grouped.items()
    }


def pct_change(before: float | None, after: float | None) -> float | None:
    if before in (None, 0) or after is None:
        return None
    return round(((after - before) / before) * 100, 1)


def value_delta(before: float | None, after: float | None) -> float | None:
    if before is None or after is None:
        return None
    return round(after - before, 1)


def write_markdown_report(results: list[dict[str, Any]], output_path: Path) -> None:
    summary = scenario_summary(results)
    scenario_order = ["small_input_small_output", "large_input_small_output", "small_input_large_output", "large_input_large_output"]

    lines = [
        "# GMS vs OpenAI Token Size Latency Report",
        "",
        f"- executed_at: {datetime.now().isoformat(timespec='seconds')}",
        f"- model: `{MODEL}`",
        f"- repetitions_per_scenario: {LIMIT}",
        f"- common_settings: `reasoning_effort={REASONING_EFFORT}`, `verbosity={VERBOSITY}`, `response_format=json_object`",
        "- small_input_small_output: 작은 input + 작은 output",
        "- large_input_small_output: 큰 input + 작은 output",
        "- small_input_large_output: 작은 input + 큰 output",
        "- large_input_large_output: 큰 input + 큰 output",
        "",
        "## Scenario Summary",
        "",
        "| Scenario | Provider | Success | Failure | Avg ms | Median ms | Min ms | Max ms | Avg prompt tokens | Avg completion tokens |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]

    for scenario in scenario_order:
        for provider in ("gms", "openai"):
            item = summary[scenario][provider]
            lines.append(
                f"| {scenario} | {provider} | {item['success_count']} | {item['failure_count']} | "
                f"{item['avg_ms']} | {item['median_ms']} | {item['min_ms']} | {item['max_ms']} | "
                f"{item['avg_prompt_tokens']} | {item['avg_completion_tokens']} |"
            )

    lines.extend([
        "",
        "## Baseline Comparison",
        "",
        "| Scenario | Provider | Avg ms delta vs small/small | Avg ms change | Avg prompt token delta | Avg completion token delta |",
        "| --- | --- | ---: | ---: | ---: | ---: |",
    ])

    baseline = "small_input_small_output"
    for scenario in scenario_order[1:]:
        for provider in ("gms", "openai"):
            base = summary[baseline][provider]
            item = summary[scenario][provider]
            lines.append(
                f"| {scenario} | {provider} | "
                f"{value_delta(base['avg_ms'], item['avg_ms'])} | "
                f"{pct_change(base['avg_ms'], item['avg_ms'])}% | "
                f"{value_delta(base['avg_prompt_tokens'], item['avg_prompt_tokens'])} | "
                f"{value_delta(base['avg_completion_tokens'], item['avg_completion_tokens'])} |"
            )

    lines.extend([
        "",
        "## Per Run",
        "",
        "| Scenario | Run | GMS ms | GMS prompt | GMS completion | OpenAI ms | OpenAI prompt | OpenAI completion | Faster |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
    ])

    for result in results:
        gms = result["gms"]
        openai = result["openai"]
        faster = "-"
        if gms["success"] and openai["success"]:
            faster = "gms" if gms["elapsed_ms"] < openai["elapsed_ms"] else "openai"

        lines.append(
            f"| {result['scenario']} | {result['run_index']} | "
            f"{gms.get('elapsed_ms')} | {gms.get('prompt_tokens')} | {gms.get('completion_tokens')} | "
            f"{openai.get('elapsed_ms')} | {openai.get('prompt_tokens')} | {openai.get('completion_tokens')} | {faster} |"
        )

    output_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


async def main() -> None:
    gms_key = load_env_value("GMS_KEY")
    openai_key = load_env_value("OPENAI_API_KEY")

    if not gms_key:
        raise RuntimeError("GMS_KEY is missing. Set it in the project root .env or ai/.env.")
    if not openai_key:
        raise RuntimeError("OPENAI_API_KEY is missing. Set it in the project root .env.")

    clients = {
        "gms": AsyncOpenAI(api_key=gms_key, base_url=GMS_BASE_URL),
        "openai": AsyncOpenAI(api_key=openai_key),
    }
    scenarios = {
        "small_input_small_output": {
            "input_size": "small",
            "output_rule": SMALL_OUTPUT_RULE,
            "max_completion_tokens": SMALL_MAX_COMPLETION_TOKENS,
        },
        "large_input_small_output": {
            "input_size": "large",
            "output_rule": SMALL_OUTPUT_RULE,
            "max_completion_tokens": SMALL_MAX_COMPLETION_TOKENS,
        },
        "small_input_large_output": {
            "input_size": "small",
            "output_rule": LARGE_OUTPUT_RULE,
            "max_completion_tokens": LARGE_MAX_COMPLETION_TOKENS,
        },
        "large_input_large_output": {
            "input_size": "large",
            "output_rule": LARGE_OUTPUT_RULE,
            "max_completion_tokens": LARGE_MAX_COMPLETION_TOKENS,
        },
    }

    results = []
    print(f"Model: {MODEL}")
    print(f"Reasoning effort: {REASONING_EFFORT}")
    print(f"Repetitions per scenario: {LIMIT}")

    for scenario_name, scenario in scenarios.items():
        print(
            f"Scenario: {scenario_name}, "
            f"max_completion_tokens={scenario['max_completion_tokens']}"
        )

        for run_index in range(1, LIMIT + 1):
            messages = build_messages(
                input_size=scenario["input_size"],
                output_rule=scenario["output_rule"],
                case_index=run_index,
            )

            gms_result = await call_provider(
                provider="gms",
                client=clients["gms"],
                messages=messages,
                max_completion_tokens=scenario["max_completion_tokens"],
            )
            openai_result = await call_provider(
                provider="openai",
                client=clients["openai"],
                messages=messages,
                max_completion_tokens=scenario["max_completion_tokens"],
            )

            results.append({
                "scenario": scenario_name,
                "run_index": run_index,
                "gms": gms_result,
                "openai": openai_result,
            })

            print(
                f"{scenario_name}/run-{run_index}: "
                f"gms={gms_result['elapsed_ms']}ms/{'OK' if gms_result['success'] else 'FAIL'}, "
                f"openai={openai_result['elapsed_ms']}ms/{'OK' if openai_result['success'] else 'FAIL'}"
            )

    REPORTS_DIR.mkdir(exist_ok=True)
    json_output_path = REPORTS_DIR / "gms_openai_latency_results.json"
    md_output_path = REPORTS_DIR / "gms_openai_latency_report.md"

    output_payload = {
        "generated_at": datetime.now().isoformat(),
        "model": MODEL,
        "limit": LIMIT,
        "settings": {
            "reasoning_effort": REASONING_EFFORT,
            "verbosity": VERBOSITY,
            "response_format": "json_object",
            "small_max_completion_tokens": SMALL_MAX_COMPLETION_TOKENS,
            "large_max_completion_tokens": LARGE_MAX_COMPLETION_TOKENS,
        },
        "summary": scenario_summary(results),
        "results": results,
    }
    json_output_path.write_text(
        json.dumps(output_payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    write_markdown_report(results, md_output_path)

    print(f"Saved JSON: {json_output_path}")
    print(f"Saved report: {md_output_path}")


if __name__ == "__main__":
    asyncio.run(main())
