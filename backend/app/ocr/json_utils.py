from __future__ import annotations

import json
import re
from typing import Any


def extract_json_object(text: str) -> dict[str, Any]:
    raw = (text or "").strip()
    if not raw:
        raise ValueError("Пустой ответ модели")

    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", raw, re.IGNORECASE)
    if fence:
        candidate = fence.group(1).strip()
        data = _try_load(candidate)
        if data is not None:
            return data

    data = _try_load(raw)
    if data is not None:
        return data

    # Scan for the largest balanced {...} object that parses as JSON.
    best: dict[str, Any] | None = None
    best_len = 0
    for match in re.finditer(r"\{", raw):
        snippet = _balanced_object(raw, match.start())
        if not snippet:
            continue
        parsed = _try_load(snippet)
        if parsed is not None and len(snippet) > best_len:
            best = parsed
            best_len = len(snippet)
    if best is not None:
        return best

    raise ValueError("Не удалось извлечь JSON-объект из ответа модели")


def _try_load(text: str) -> dict[str, Any] | None:
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        return None
    return data if isinstance(data, dict) else None


def _balanced_object(text: str, start: int) -> str | None:
    depth = 0
    in_string = False
    escape = False
    for index in range(start, len(text)):
        char = text[index]
        if in_string:
            if escape:
                escape = False
            elif char == "\\":
                escape = True
            elif char == '"':
                in_string = False
            continue
        if char == '"':
            in_string = True
        elif char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                return text[start : index + 1]
    return None
