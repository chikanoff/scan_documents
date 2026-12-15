from __future__ import annotations

import mimetypes
import uuid
from pathlib import Path
from typing import Any
from uuid import UUID

from fastapi import HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.storage import delete_document_files, ensure_parent, original_path
from app.export.xlsx import build_xlsx_bytes
from app.models.document import Document, DocumentPage, DocumentStatus
from app.models.user import User, UserRole
from app.schemas.documents import DocumentDetail, DocumentListItem, DocumentPageOut, ProcessingLogEntry
from app.workers.tasks import process_document_task

ALLOWED_SUFFIXES = {".pdf", ".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".bmp"}


def _page_out(document_id: UUID, page: DocumentPage) -> DocumentPageOut:
    return DocumentPageOut(
        id=page.id,
        page_number=page.page_number,
        image_url=f"/api/documents/{document_id}/pages/{page.page_number}/image",
        has_html=bool(page.html),
    )


def _log_entries(raw: list | None) -> list[ProcessingLogEntry] | None:
    if not raw:
        return None
    entries: list[ProcessingLogEntry] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        entries.append(
            ProcessingLogEntry(
                ts=str(item.get("ts") or ""),
                level=str(item.get("level") or "info"),
                step=item.get("step"),
                message=str(item.get("message") or ""),
                progress=item.get("progress"),
            )
        )
    return entries


def to_list_item(doc: Document) -> DocumentListItem:
    item = DocumentListItem.model_validate(doc)
    if doc.owner is not None:
        item.owner_username = doc.owner.username
    return item


def _visible(user: User):
    if user.role == UserRole.admin:
        return select(Document)
    return select(Document).where(Document.owner_id == user.id)


def to_detail(doc: Document) -> DocumentDetail:
    base = to_list_item(doc)
    return DocumentDetail(
        **base.model_dump(),
        content_type=doc.content_type,
        result_json=doc.result_json,
        validation_errors=doc.validation_errors,
        error_message=doc.error_message,
        processing_log=_log_entries(doc.processing_log),
        pages=[_page_out(doc.id, page) for page in doc.pages],
    )


def list_documents(db: Session, user: User) -> list[DocumentListItem]:
    stmt = (
        _visible(user)
        .options(selectinload(Document.owner))
        .order_by(Document.created_at.desc())
    )
    docs = db.scalars(stmt).all()
    return [to_list_item(doc) for doc in docs]


def get_document(db: Session, document_id: UUID, user: User) -> Document:
    doc = db.scalar(
        _visible(user)
        .where(Document.id == document_id)
        .options(selectinload(Document.pages), selectinload(Document.owner))
    )
    if doc is None:
        raise HTTPException(status_code=404, detail="Документ не найден")
    return doc


async def upload_documents(db: Session, files: list[UploadFile], user: User) -> list[DocumentDetail]:
    if not files:
        raise HTTPException(status_code=400, detail="Файлы не переданы")

    created: list[Document] = []
    for upload in files:
        filename = upload.filename or "document"
        suffix = Path(filename).suffix.lower()
        if suffix not in ALLOWED_SUFFIXES:
            raise HTTPException(status_code=400, detail=f"Неподдерживаемый формат: {filename}")

        document_id = uuid.uuid4()
        content_type = upload.content_type or mimetypes.guess_type(filename)[0] or "application/octet-stream"
        dest = ensure_parent(original_path(document_id, filename))
        content = await upload.read()
        if not content:
            raise HTTPException(status_code=400, detail=f"Пустой файл: {filename}")
        dest.write_bytes(content)

        doc = Document(
            id=document_id,
            original_filename=filename,
            content_type=content_type,
            storage_path=str(dest),
            status=DocumentStatus.pending,
            progress=0,
            owner_id=user.id,
        )
        db.add(doc)
        created.append(doc)

    db.commit()
    for doc in created:
        db.refresh(doc)
        process_document_task.delay(str(doc.id))

    return [to_detail(get_document(db, doc.id, user)) for doc in created]


def patch_result_json(
    db: Session,
    document_id: UUID,
    result_json: dict[str, Any],
    user: User,
) -> DocumentDetail:
    from app.templates.registry import get_template

    doc = get_document(db, document_id, user)
    doc.result_json = result_json

    template = get_template(doc.document_type) if doc.document_type else None
    errors: list[str] = []
    if template is not None:
        try:
            validated = template.schema_model().model_validate(result_json).model_dump(mode="json")
            doc.result_json = validated
            errors = template.validate(validated)
        except Exception as exc:  # noqa: BLE001
            errors = [f"Схема JSON: {exc}"]

    doc.validation_errors = errors or None
    if errors:
        doc.status = DocumentStatus.needs_review
    elif doc.status in {DocumentStatus.error, DocumentStatus.needs_review, DocumentStatus.ready}:
        doc.status = DocumentStatus.ready
        doc.error_message = None

    db.add(doc)
    db.commit()
    return to_detail(get_document(db, document_id, user))


def export_json(db: Session, document_id: UUID, user: User) -> dict[str, Any]:
    doc = get_document(db, document_id, user)
    if doc.result_json is None:
        raise HTTPException(status_code=404, detail="JSON ещё не готов")
    return doc.result_json


def export_xlsx(db: Session, document_id: UUID, user: User) -> tuple[bytes, str]:
    doc = get_document(db, document_id, user)
    if doc.result_json is None:
        raise HTTPException(status_code=404, detail="JSON ещё не готов")
    payload = build_xlsx_bytes(doc.document_type, doc.result_json)
    name = Path(doc.original_filename).stem + ".xlsx"
    return payload, name


def page_image_file(db: Session, document_id: UUID, page_number: int, user: User) -> Path:
    doc = get_document(db, document_id, user)
    page = next((p for p in doc.pages if p.page_number == page_number), None)
    if page is None:
        raise HTTPException(status_code=404, detail="Страница не найдена")
    path = Path(page.image_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Файл страницы не найден")
    return path


def delete_document(db: Session, document_id: UUID, user: User) -> None:
    doc = get_document(db, document_id, user)
    db.delete(doc)
    db.commit()
    delete_document_files(document_id)
