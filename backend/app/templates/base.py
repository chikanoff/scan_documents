from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any

from pydantic import BaseModel


class DocumentTemplate(ABC):
    type_id: str
    display_name: str

    @abstractmethod
    def schema_model(self) -> type[BaseModel]:
        raise NotImplementedError

    @abstractmethod
    def json_prompt(self) -> str:
        raise NotImplementedError

    @abstractmethod
    def merge_pages(self, page_payloads: list[dict[str, Any]]) -> dict[str, Any]:
        raise NotImplementedError

    @abstractmethod
    def validate(self, data: dict[str, Any]) -> list[str]:
        raise NotImplementedError

    def schema_hint(self) -> dict[str, Any]:
        return self.schema_model().model_json_schema()
