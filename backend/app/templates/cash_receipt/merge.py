from __future__ import annotations

from typing import Any


SCALAR_KEYS = (
    "organization",
    "address",
    "unp",
    "rn_skko",
    "payment_document_number",
    "total_vat",
    "total_amount",
    "payment_method",
    "cash_tendered",
    "change",
    "cashier",
    "datetime",
    "uid",
    "cash_document_number",
    "card_mask",
    "rrn",
    "bonuses",
    "currency",
)


def merge_receipt_pages(page_payloads: list[dict[str, Any]]) -> dict[str, Any]:
    if not page_payloads:
        return {"items": [], "currency": "BYN"}

    base = dict(page_payloads[0])
    items: list[dict[str, Any]] = []
    for page in page_payloads:
        items.extend(page.get("items") or [])
    result = {key: base.get(key) for key in SCALAR_KEYS}
    for page in page_payloads[1:]:
        for key in SCALAR_KEYS:
            if result.get(key) in (None, "", []):
                value = page.get(key)
                if value not in (None, "", []):
                    result[key] = value
    result["items"] = items
    if not result.get("currency"):
        result["currency"] = "BYN"
    return result
