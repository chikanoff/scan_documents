from __future__ import annotations

import logging
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from app.core.db import SessionLocal
from app.models.document import Document, DocumentPage, DocumentStatus
from app.ocr.pipeline import process_document
from app.ocr.progress import ProgressReporter
from app.ocr.user_text import explain_failure
from app.workers.celery_app import celery_app

logger = logging.getLogger(__name__)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


@celery_app.task(name="process_document")
def process_document_task(document_id: str) -> dict:
    doc_uuid = UUID(document_id)
    db = SessionLocal()
    try:
        doc = db.get(Document, doc_uuid)
        if doc is None:
            return {"ok": False, "error": "not_found"}

        doc.status = DocumentStatus.processing
        doc.error_message = None
        doc.progress = 1
        doc.processing_started_at = _utcnow()
        doc.processing_finished_at = None
        doc.processing_log = [
            {
                "ts": doc.processing_started_at.isoformat(),
                "level": "info",
                "step": "queue",
                "message": "Документ взят в обработку",
                "progress": 1,
            }
        ]
        doc.ocr_engine = None
        doc.json_engine = None
        db.add(doc)
        db.commit()

        reporter = ProgressReporter(doc_uuid)
        reporter.log = list(doc.processing_log or [])
        reporter.progress = 1

        try:
            result = process_document(doc_uuid, Path(doc.storage_path), progress=reporter)
        except Exception as exc:  # noqa: BLE001
            logger.exception("Не удалось обработать документ %s", document_id)
            message = explain_failure(exc)
            doc = db.get(Document, doc_uuid)
            if doc is not None:
                doc.status = DocumentStatus.error
                doc.error_message = message
                doc.progress = doc.progress or 0
                doc.processing_finished_at = _utcnow()
                log = list(doc.processing_log or [])
                log.append(
                    {
                        "ts": _utcnow().isoformat(),
                        "level": "error",
                        "step": "crash",
                        "message": message,
                        "progress": doc.progress,
                    }
                )
                doc.processing_log = log
                db.add(doc)
                db.commit()
            return {"ok": False, "error": message}

        doc = db.get(Document, doc_uuid)
        if doc is None:
            return {"ok": False, "error": "not_found"}

        for page in list(doc.pages):
            db.delete(page)
        db.flush()

        for page in result.pages:
            db.add(
                DocumentPage(
                    document_id=doc.id,
                    page_number=page.page_number,
                    image_path=str(page.image_path),
                    ocr_image_path=str(page.ocr_image_path),
                    html=page.html,
                )
            )

        doc.document_type = result.document_type
        doc.ocr_engine = result.ocr_engine
        doc.json_engine = result.json_engine
        doc.engine = result.json_engine or result.ocr_engine
        doc.result_json = result.result_json
        doc.validation_errors = result.validation_errors or None
        doc.error_message = result.error_message
        doc.progress = 100
        doc.processing_finished_at = _utcnow()
        doc.processing_log = reporter.log

        if result.result_json is None:
            doc.status = (
                DocumentStatus.error
                if result.ocr_engine is None and result.json_engine is None
                else DocumentStatus.needs_review
            )
        elif result.validation_errors:
            doc.status = DocumentStatus.needs_review
        else:
            doc.status = DocumentStatus.ready

        db.add(doc)
        db.commit()
        return {
            "ok": True,
            "status": doc.status.value,
            "type": doc.document_type.value if doc.document_type else None,
            "ocr_engine": doc.ocr_engine.value if doc.ocr_engine else None,
            "json_engine": doc.json_engine.value if doc.json_engine else None,
        }
    finally:
        db.close()
