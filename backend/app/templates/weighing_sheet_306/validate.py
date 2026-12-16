from __future__ import annotations

from typing import Any


def _num(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _fmt(value: float) -> str:
    return f"{value:.2f}".rstrip("0").rstrip(".")


def _direction(stated: float, computed: float, unit: str) -> str:
    gap = stated - computed
    size = _fmt(abs(gap))
    if gap > 0:
        return f"в ведомости больше на {size} {unit}"
    return f"в ведомости меньше на {size} {unit}"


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
        inv = str(row.get("inventory_number") or "").strip() or f"строка {idx}"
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
                    f"{inv}: прирост {_fmt(gain)} кг, а {_fmt(curr)} − {_fmt(prev)} = {_fmt(expected)} кг. "
                    f"Расхождение {_fmt(gain - expected)} кг."
                )
        elif prev is not None and curr is not None and gain is None and abs(curr - prev) > tol:
            errors.append(
                f"{inv}: прирост на бланке пустой, а {_fmt(curr)} − {_fmt(prev)} = {_fmt(curr - prev)} кг."
            )
        if prev is None or curr is None:
            errors.append(f"{inv}: не заполнена масса.")

    total_heads = _num(data.get("total_heads"))
    total_prev = _num(data.get("total_weight_previous_kg"))
    total_curr = _num(data.get("total_weight_current_kg"))
    total_gain = _num(data.get("total_gain_kg"))
    total_tol = max(tol, 5)

    if total_heads is not None and abs(total_heads - sum_heads) > tol:
        errors.append(
            f"Головы: в итоге {_fmt(total_heads)}, сумма строк {_fmt(sum_heads)}, "
            f"{_direction(total_heads, sum_heads, 'гол.')}."
        )
    if total_prev is not None and abs(total_prev - sum_prev) > total_tol:
        errors.append(
            f"Масса ранее: в итоге {_fmt(total_prev)} кг, сумма строк {_fmt(sum_prev)} кг, "
            f"{_direction(total_prev, sum_prev, 'кг')}."
        )
    if total_curr is not None and abs(total_curr - sum_curr) > total_tol:
        errors.append(
            f"Масса сейчас: в итоге {_fmt(total_curr)} кг, сумма строк {_fmt(sum_curr)} кг, "
            f"{_direction(total_curr, sum_curr, 'кг')}."
        )
    if total_gain is not None and abs(total_gain - sum_gain) > total_tol:
        errors.append(
            f"Прирост: в итоге {_fmt(total_gain)} кг, сумма строк {_fmt(sum_gain)} кг, "
            f"{_direction(total_gain, sum_gain, 'кг')}."
        )
    if total_prev is not None and total_curr is not None and total_gain is not None:
        from_header = total_curr - total_prev
        if abs(total_gain - from_header) > total_tol:
            errors.append(
                f"В шапке прирост не равен разнице итогов: {_fmt(total_curr)} − {_fmt(total_prev)} = "
                f"{_fmt(from_header)} кг, указано {_fmt(total_gain)} кг."
            )
    from_rows = sum_curr - sum_prev
    if abs(sum_gain - from_rows) > total_tol:
        errors.append(
            f"По строкам прирост не равен разнице масс: {_fmt(sum_curr)} − {_fmt(sum_prev)} = "
            f"{_fmt(from_rows)} кг, сумма приростов {_fmt(sum_gain)} кг."
        )

    return errors
