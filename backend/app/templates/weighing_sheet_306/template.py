from __future__ import annotations

from typing import Any

from pydantic import BaseModel

from app.models.document import DocumentType
from app.templates.base import DocumentTemplate
from app.templates.weighing_sheet_306.merge import merge_weighing_pages
from app.templates.weighing_sheet_306.prompt import JSON_PROMPT
from app.templates.weighing_sheet_306.schema import WeighingSheet306
from app.templates.weighing_sheet_306.validate import validate_weighing


class WeighingSheet306Template(DocumentTemplate):
    type_id = DocumentType.weighing_sheet_306.value
    display_name = "Ведомость взвешивания 306-АПК"

    def schema_model(self) -> type[BaseModel]:
        return WeighingSheet306

    def json_prompt(self) -> str:
        return JSON_PROMPT

    def merge_pages(self, page_payloads: list[dict[str, Any]]) -> dict[str, Any]:
        return merge_weighing_pages(page_payloads)

    def validate(self, data: dict[str, Any]) -> list[str]:
        return validate_weighing(data)
