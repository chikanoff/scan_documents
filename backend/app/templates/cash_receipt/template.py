from __future__ import annotations

from typing import Any

from pydantic import BaseModel

from app.models.document import DocumentType
from app.templates.base import DocumentTemplate
from app.templates.cash_receipt.merge import merge_receipt_pages
from app.templates.cash_receipt.prompt import JSON_PROMPT
from app.templates.cash_receipt.schema import CashReceipt
from app.templates.cash_receipt.validate import validate_receipt


class CashReceiptTemplate(DocumentTemplate):
    type_id = DocumentType.cash_receipt.value
    display_name = "Кассовый чек"

    def schema_model(self) -> type[BaseModel]:
        return CashReceipt

    def json_prompt(self) -> str:
        return JSON_PROMPT

    def merge_pages(self, page_payloads: list[dict[str, Any]]) -> dict[str, Any]:
        return merge_receipt_pages(page_payloads)

    def validate(self, data: dict[str, Any]) -> list[str]:
        return validate_receipt(data)
