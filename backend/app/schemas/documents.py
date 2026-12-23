from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field, computed_field

from app.models.document import DocumentStatus, DocumentType, OcrEngine


class ProcessingLogEntry(BaseModel):
    ts: str
    level: str = "info"
    step: str | None = None
    message: str
    progress: int | None = None


class DocumentPageOut(BaseModel):
    id: UUID
    page_number: int
    image_url: str
    has_html: bool

    model_config = {"from_attributes": True}


class DocumentListItem(BaseModel):
    id: UUID
    original_filename: str
    status: DocumentStatus
    document_type: DocumentType | None
    engine: OcrEngine | None = None
    ocr_engine: OcrEngine | None = None
    json_engine: OcrEngine | None = None
    progress: int = 0
    processing_started_at: datetime | None = None
    processing_finished_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    owner_username: str | None = None

    model_config = {"from_attributes": True}

    @computed_field  # type: ignore[prop-decorator]
    @property
    def duration_seconds(self) -> float | None:
        if self.processing_started_at is None:
            return None
        end = self.processing_finished_at or datetime.now(self.processing_started_at.tzinfo)
        return max(0.0, (end - self.processing_started_at).total_seconds())


class DocumentProgress(BaseModel):
    id: UUID
    status: DocumentStatus
    progress: int
    duration_seconds: float | None = None
    document_type: DocumentType | None = None
    engine: OcrEngine | None = None
    ocr_engine: OcrEngine | None = None
    json_engine: OcrEngine | None = None


class DocumentDetail(DocumentListItem):
    content_type: str
    result_json: dict[str, Any] | None
    validation_errors: list[str] | None
    error_message: str | None
    processing_log: list[ProcessingLogEntry] | None = None
    pages: list[DocumentPageOut]


class DocumentPatch(BaseModel):
    result_json: dict[str, Any] = Field(..., description="Edited structured document JSON")


class DocumentJsonExport(BaseModel):
    ids: list[UUID] = Field(min_length=1, max_length=200)


class HealthOut(BaseModel):
    status: str
    chandra: str
    database: str
