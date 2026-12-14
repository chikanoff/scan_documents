from __future__ import annotations

from app.models.document import DocumentType
from app.templates.base import DocumentTemplate
from app.templates.cash_receipt import CashReceiptTemplate
from app.templates.weighing_sheet_306 import WeighingSheet306Template

_TEMPLATES: dict[str, DocumentTemplate] = {
    DocumentType.weighing_sheet_306.value: WeighingSheet306Template(),
    DocumentType.cash_receipt.value: CashReceiptTemplate(),
}


def get_template(type_id: str | DocumentType) -> DocumentTemplate | None:
    key = type_id.value if isinstance(type_id, DocumentType) else type_id
    return _TEMPLATES.get(key)


def list_templates() -> list[DocumentTemplate]:
    return list(_TEMPLATES.values())
