from __future__ import annotations

import threading
from datetime import datetime, timezone
from typing import Any, Callable
from uuid import UUID

from app.core.db import SessionLocal
from app.models.document import Document, OcrEngine


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ProgressReporter:
    """Пишет шаги обработки в БД, чтобы фронт видел прогресс при опросе."""

    def __init__(self, document_id: UUID) -> None:
        self.document_id = document_id
        self.log: list[dict[str, Any]] = []
        self.progress = 0
        self.ocr_engine: OcrEngine | None = None
        self.json_engine: OcrEngine | None = None
        self._lock = threading.Lock()

    def emit(
        self,
        message: str,
        *,
        progress: int | None = None,
        step: str | None = None,
        level: str = "info",
        ocr_engine: OcrEngine | None = None,
        json_engine: OcrEngine | None = None,
    ) -> None:
        with self._lock:
            self._emit(
                message,
                progress=progress,
                step=step,
                level=level,
                ocr_engine=ocr_engine,
                json_engine=json_engine,
            )

    def _emit(
        self,
        message: str,
        *,
        progress: int | None = None,
        step: str | None = None,
        level: str = "info",
        ocr_engine: OcrEngine | None = None,
        json_engine: OcrEngine | None = None,
    ) -> None:
        if progress is not None:
            self.progress = max(0, min(100, progress))
        if ocr_engine is not None:
            self.ocr_engine = ocr_engine
        if json_engine is not None:
            self.json_engine = json_engine

        entry = {
            "ts": _utcnow().isoformat(),
            "level": level,
            "step": step,
            "message": message,
            "progress": self.progress,
        }
        self.log.append(entry)
        self._flush()

    def _flush(self) -> None:
        db = SessionLocal()
        try:
            doc = db.get(Document, self.document_id)
            if doc is None:
                return
            doc.progress = self.progress
            doc.processing_log = list(self.log)
            if self.ocr_engine is not None:
                doc.ocr_engine = self.ocr_engine
            if self.json_engine is not None:
                doc.json_engine = self.json_engine
                doc.engine = self.json_engine
            db.add(doc)
            db.commit()
        finally:
            db.close()


ProgressCallback = Callable[..., None]
