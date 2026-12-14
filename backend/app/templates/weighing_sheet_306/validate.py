from __future__ import annotations

from typing import Any


def _num(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def validate_weighing(data: dict[str, Any], *, tol: float = 1.5) -> list[str]:
    errors: list[str] = []
    rows = data.get("rows") or []
    if not rows:
        errors.append("Нет строк животных")

    sum_heads = 0.0
    sum_prev = 0.0
    sum_curr = 0.0
    sum_gain = 0.0

    for idx, row in enumerate(rows, start=1):
        prev = _num(row.get("weight_previous_kg"))
        curr = _num(row.get("weight_current_kg"))
        gain = _num(row.get("gain_kg"))
        heads = _num(row.get("heads")) or 0.0
        sum_heads += heads
        if prev is not None:
            sum_prev += prev
        if curr is not None:
            sum_curr += curr
        if gain is not None:
            sum_gain += gain
        if prev is not None and curr is not None and gain is not None:
            expected = curr - prev
            if abs(expected - gain) > tol:
                errors.append(
                    f"Строка {idx}: прирост {gain} не сходится с разницей масс {expected:.2f}"
                )

    total_heads = _num(data.get("total_heads"))
    total_prev = _num(data.get("total_weight_previous_kg"))
    total_curr = _num(data.get("total_weight_current_kg"))
    total_gain = _num(data.get("total_gain_kg"))

    if total_heads is not None and abs(total_heads - sum_heads) > tol:
        errors.append(f"Итого голов {total_heads} ≠ сумма строк {sum_heads}")
    if total_prev is not None and abs(total_prev - sum_prev) > max(tol, 5):
        errors.append(f"Итого масса ранее {total_prev} ≠ сумма строк {sum_prev}")
    if total_curr is not None and abs(total_curr - sum_curr) > max(tol, 5):
        errors.append(f"Итого масса сейчас {total_curr} ≠ сумма строк {sum_curr}")
    if total_gain is not None and abs(total_gain - sum_gain) > max(tol, 5):
        errors.append(f"Итого прирост {total_gain} ≠ сумма строк {sum_gain}")

    return errors
