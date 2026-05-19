from typing import Any, Dict, List


def check_keywords_schema(response: Dict[str, Any]) -> Dict[str, Any]:
    """keywords 필드가 유효한 구조와 값 범위를 만족하는지 확인한다."""
    keywords = response.get("keywords")
    if keywords is None:
        return {"passed": False, "reason": "keywords field missing"}

    total = keywords.get("total_words_spoken")
    top_words: List[Dict[str, Any]] = keywords.get("top_words", [])

    if total is None or total < 0:
        return {"passed": False, "reason": f"invalid total_words_spoken: {total}"}

    if len(top_words) > 10:
        return {"passed": False, "reason": f"top_words exceeds 10: {len(top_words)}"}

    for item in top_words:
        if not isinstance(item.get("keyword"), str):
            return {"passed": False, "reason": f"keyword is not str: {item}"}
        if not isinstance(item.get("frequency"), int) or item["frequency"] <= 0:
            return {"passed": False, "reason": f"invalid frequency: {item}"}

    return {
        "passed": True,
        "total_words_spoken": total,
        "top_words_count": len(top_words),
    }


def run_word_frequency_checks(response: Dict[str, Any]) -> Dict[str, Any]:
    schema = check_keywords_schema(response)
    return {
        "passed": schema["passed"],
        "keywords_schema": schema,
    }