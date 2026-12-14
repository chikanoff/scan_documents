from __future__ import annotations

from typing import Any


HEADER_KEYS = (
    "organization",
    "department",
    "statement_number",
    "statement_date",
    "animal_group",
    "assigned_to",
    "previous_weighing_date",
)

FOOTER_KEYS = (
    "total_heads",
    "total_weight_previous_kg",
    "total_weight_current_kg",
    "total_gain_kg",
    "total_gain_reported",
    "average_gain_per_head",
    "zootechnician",
    "farm_manager",
    "responsible_person",
    "accountant",
)


def _first_nonempty(pages: list[dict[str, Any]], key: str) -> Any:
    for page in pages:
        value = page.get(key)
        if value is None:
            continue
        if isinstance(value, str) and not value.strip():
            continue
        return value
    return None


def _last_nonempty(pages: list[dict[str, Any]], key: str) -> Any:
    for page in reversed(pages):
        value = page.get(key)
        if value is None:
            continue
        if isinstance(value, str) and not value.strip():
            continue
        return value
    return None


def merge_weighing_pages(page_payloads: list[dict[str, Any]]) -> dict[str, Any]:
    rows: list[dict[str, Any]] = []
    seen: set[str] = set()
    for page in page_payloads:
        for row in page.get("rows") or []:
            inv = str(row.get("inventory_number") or "").strip()
            if not inv:
                continue
            key = inv
            if key in seen:
                continue
            seen.add(key)
            rows.append(row)

    result: dict[str, Any] = {"rows": rows}
    for key in HEADER_KEYS:
        result[key] = _first_nonempty(page_payloads, key)
    for key in FOOTER_KEYS:
        result[key] = _last_nonempty(page_payloads, key)
    return result
