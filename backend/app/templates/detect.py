from __future__ import annotations

import re

from app.models.document import DocumentType


def _norm(html: str) -> str:
    text = re.sub(r"<[^>]+>", " ", html or "")
    text = re.sub(r"\s+", " ", text).lower()
    return text


def detect_document_type(html: str) -> DocumentType:
    text = _norm(html)

    weighing_hits = sum(
        1
        for needle in (
            "ведомость",
            "взвешивания",
            "306-апк",
            "306 апк",
            "живая масса",
            "инвентарный номер",
            "прирост",
        )
        if needle in text
    )
    receipt_hits = sum(
        1
        for needle in (
            "итого к оплате",
            "унп",
            "скко",
            "платежный документ",
            "кассир",
            "ндс",
            "byn",
        )
        if needle in text
    )

    if weighing_hits >= 2 and weighing_hits >= receipt_hits:
        return DocumentType.weighing_sheet_306
    if receipt_hits >= 2 and receipt_hits > weighing_hits:
        return DocumentType.cash_receipt
    if "ведомость" in text and "взвешиван" in text:
        return DocumentType.weighing_sheet_306
    if "итого к оплате" in text or "платежный документ" in text:
        return DocumentType.cash_receipt
    return DocumentType.unknown


DETECT_PROMPT = """По HTML страницы документа определи тип.
Ответь одним словом без пояснений:
weighing_sheet_306 — ведомость взвешивания животных 306-АПК
cash_receipt — кассовый чек / платежный документ
unknown — другое
"""


def parse_detect_answer(answer: str) -> DocumentType:
    value = (answer or "").strip().lower()
    if "weighing_sheet_306" in value:
        return DocumentType.weighing_sheet_306
    if "cash_receipt" in value:
        return DocumentType.cash_receipt
    if DocumentType.weighing_sheet_306.value in value:
        return DocumentType.weighing_sheet_306
    if DocumentType.cash_receipt.value in value:
        return DocumentType.cash_receipt
    return DocumentType.unknown
