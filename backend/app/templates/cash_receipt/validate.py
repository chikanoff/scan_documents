from __future__ import annotations

import re
from typing import Any


def _num(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def validate_receipt(data: dict[str, Any], *, tol: float = 0.05) -> list[str]:
    errors: list[str] = []
    items = data.get("items") or []
    if not items:
        errors.append("Нет позиций товаров")

    items_sum = 0.0
    for idx, item in enumerate(items, start=1):
        qty = _num(item.get("quantity"))
        price = _num(item.get("unit_price"))
        amount = _num(item.get("amount"))
        if amount is not None:
            items_sum += amount
        if qty is not None and price is not None and amount is not None:
            expected = qty * price
            if abs(expected - amount) > max(tol, 0.1):
                errors.append(
                    f"Позиция {idx}: {qty}×{price}={expected:.2f}, на чеке {amount}"
                )

    total = _num(data.get("total_amount"))
    if total is not None and items and abs(total - items_sum) > max(tol, 0.1):
        errors.append(f"Итого к оплате {total} ≠ сумма позиций {items_sum:.2f}")

    uid = str(data.get("uid") or "").strip()
    if uid and not re.fullmatch(r"[0-9A-Fa-f]{24}", uid):
        errors.append(f"УИ должен быть 24 hex-символа, получено: {uid}")

    unp = str(data.get("unp") or "").strip()
    if unp and not re.fullmatch(r"\d{9}", unp):
        errors.append(f"УНП должен быть 9 цифр, получено: {unp}")

    return errors
