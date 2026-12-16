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


def _included_vat(amount: float, rate: float) -> float:
    if rate == 0:
        return 0.0
    return amount * rate / (100.0 + rate)


def _line_vat(item: dict[str, Any]) -> float | None:
    """НДС позиции. Цена уже включает НДС.

    На чеке «НДС за 1 единицу» бывает и налогом одной единицы, и налогом всей строки.
    Берём тот вариант, который ближе к ставке.
    """
    amount = _num(item.get("amount"))
    rate = _num(item.get("vat_rate"))
    per_unit = _num(item.get("vat_per_unit"))
    qty = _num(item.get("quantity"))
    from_rate = _included_vat(amount, rate) if amount is not None and rate is not None else None
    if per_unit is not None:
        as_each = per_unit * (qty if qty is not None else 1.0)
        if from_rate is not None:
            return per_unit if abs(per_unit - from_rate) <= abs(as_each - from_rate) else as_each
        if amount is not None and as_each > amount + 0.02 and per_unit <= amount + 0.02:
            return per_unit
        return as_each
    return from_rate


def validate_receipt(data: dict[str, Any], *, tol: float = 0.02) -> list[str]:
    errors: list[str] = []
    items = data.get("items") or []
    if not items:
        errors.append("Нет позиций товаров")

    items_sum = 0.0
    amount_lines = 0
    vat_sum = 0.0
    vat_lines = 0
    for idx, item in enumerate(items, start=1):
        qty = _num(item.get("quantity"))
        price = _num(item.get("unit_price"))
        amount = _num(item.get("amount"))
        if amount is not None:
            items_sum += amount
            amount_lines += 1
        if qty is not None and price is not None and amount is not None:
            expected = qty * price
            if abs(expected - amount) > tol:
                errors.append(
                    f"Позиция {idx}: {qty}×{price}={expected:.2f}, на чеке {amount}"
                )
        elif qty is not None and price is not None and amount is None:
            errors.append(f"Позиция {idx}: нет суммы, по цене {(qty * price):.2f}")

        line_vat = _line_vat(item)
        if line_vat is not None and amount is not None:
            vat_sum += line_vat
            vat_lines += 1
        rate = _num(item.get("vat_rate"))
        per_unit = _num(item.get("vat_per_unit"))
        if amount is not None and rate not in (None, 0) and per_unit is not None:
            from_rate = _included_vat(amount, rate)
            as_each = per_unit * (qty if qty is not None else 1.0)
            if min(abs(per_unit - from_rate), abs(as_each - from_rate)) > tol:
                errors.append(
                    f"Позиция {idx}: НДС {per_unit} не сходится со ставкой {rate:g}% ({from_rate:.2f})"
                )

    total = _num(data.get("total_amount"))
    total_tol = max(0.05, 0.01 * amount_lines)
    if total is not None and items and abs(total - items_sum) > total_tol:
        errors.append(f"Итого к оплате {total} ≠ сумма позиций {items_sum:.2f}")

    stated_vat = _num(data.get("total_vat"))
    vat_tol = max(0.05, 0.02 * max(amount_lines, 1))
    if stated_vat is not None and amount_lines:
        if vat_lines == amount_lines:
            if abs(stated_vat - vat_sum) > vat_tol:
                errors.append(f"Итого НДС {stated_vat} ≠ по позициям {vat_sum:.2f}")
        elif abs(stated_vat) > tol:
            vat20 = items_sum * 20 / 120
            vat10 = items_sum * 10 / 110
            if abs(stated_vat - vat20) > vat_tol and abs(stated_vat - vat10) > vat_tol:
                errors.append(f"Итого НДС {stated_vat} ≠ 20% от суммы позиций {vat20:.2f}")

    tendered = _num(data.get("cash_tendered"))
    change = _num(data.get("change"))
    bonuses = _num(data.get("bonuses")) or 0.0
    payable = total if total is not None else (items_sum if amount_lines else None)
    if tendered is not None and payable is not None:
        expected_cash = payable + (change or 0.0)
        expected_with_bonus = expected_cash - bonuses
        cash_ok = abs(tendered - expected_cash) <= tol
        bonus_pays = bonuses > 0 and not cash_ok and abs(tendered - expected_with_bonus) <= tol
        expected_tendered = expected_with_bonus if bonus_pays else expected_cash
        if abs(tendered - expected_tendered) > tol:
            errors.append(
                f"Внесено {tendered:.2f} ≠ итог + сдача {expected_tendered:.2f}"
            )

    uid = str(data.get("uid") or "").strip()
    if uid and not re.fullmatch(r"[0-9A-Fa-f]{24}", uid):
        errors.append(f"УИ должен состоять из 24 знаков: цифры и латинские буквы. Сейчас: {uid}")

    unp = str(data.get("unp") or "").strip()
    if unp and not re.fullmatch(r"\d{9}", unp):
        errors.append(f"УНП должен быть 9 цифр, получено: {unp}")

    return errors
