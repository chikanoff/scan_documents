from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, File, UploadFile, status
from fastapi.responses import FileResponse, JSONResponse, Response
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_session
from app.models.user import User
from app.schemas.documents import (
    DocumentDetail,
    DocumentJsonExport,
    DocumentListItem,
    DocumentPatch,
    DocumentProgress,
)
from app.services import documents as documents_service

router = APIRouter()


@router.get("", response_model=list[DocumentListItem])
def list_documents(
    db: Session = Depends(get_session),
    user: User = Depends(get_current_user),
) -> list[DocumentListItem]:
    return documents_service.list_documents(db, user)


@router.post("", response_model=list[DocumentDetail])
async def upload_documents(
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_session),
    user: User = Depends(get_current_user),
) -> list[DocumentDetail]:
    return await documents_service.upload_documents(db, files, user)


@router.post("/export.json")
def export_json_bundle(
    body: DocumentJsonExport,
    db: Session = Depends(get_session),
    user: User = Depends(get_current_user),
) -> Response:
    payload, media_type, _filename, headers = documents_service.export_json_bundle(db, body.ids, user)
    return Response(content=payload, media_type=media_type, headers=headers)


@router.get("/progress", response_model=list[DocumentProgress])
def list_progress(
    db: Session = Depends(get_session),
    user: User = Depends(get_current_user),
) -> list[DocumentProgress]:
    return documents_service.list_active_progress(db, user)


@router.get("/{document_id}", response_model=DocumentDetail)
def get_document(
    document_id: UUID,
    db: Session = Depends(get_session),
    user: User = Depends(get_current_user),
) -> DocumentDetail:
    return documents_service.to_detail(documents_service.get_document(db, document_id, user))


@router.patch("/{document_id}", response_model=DocumentDetail)
def patch_document(
    document_id: UUID,
    body: DocumentPatch,
    db: Session = Depends(get_session),
    user: User = Depends(get_current_user),
) -> DocumentDetail:
    return documents_service.patch_result_json(db, document_id, body.result_json, user)


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: UUID,
    db: Session = Depends(get_session),
    user: User = Depends(get_current_user),
) -> Response:
    documents_service.delete_document(db, document_id, user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)



@router.get("/{document_id}/download.json")
def download_json(
    document_id: UUID,
    db: Session = Depends(get_session),
    user: User = Depends(get_current_user),
) -> JSONResponse:
    payload = documents_service.export_json(db, document_id, user)
    return JSONResponse(
        content=payload,
        headers={"Content-Disposition": f'attachment; filename="{document_id}.json"'},
    )


@router.get("/{document_id}/download.xlsx")
def download_xlsx(
    document_id: UUID,
    db: Session = Depends(get_session),
    user: User = Depends(get_current_user),
) -> Response:
    payload, filename = documents_service.export_xlsx(db, document_id, user)
    return Response(
        content=payload,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{document_id}/pages/{page_number}/image")
def page_image(
    document_id: UUID,
    page_number: int,
    db: Session = Depends(get_session),
    user: User = Depends(get_current_user),
) -> FileResponse:
    path = documents_service.page_image_file(db, document_id, page_number, user)
    return FileResponse(path, media_type="image/jpeg")
