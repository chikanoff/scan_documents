import shutil
from pathlib import Path
from uuid import UUID

from app.core.config import get_settings


def files_root() -> Path:
    root = Path(get_settings().files_dir)
    root.mkdir(parents=True, exist_ok=True)
    return root


def document_dir(document_id: UUID) -> Path:
    path = files_root() / str(document_id)
    path.mkdir(parents=True, exist_ok=True)
    return path


def original_path(document_id: UUID, filename: str) -> Path:
    return document_dir(document_id) / "original" / filename


def page_image_path(document_id: UUID, page_number: int, *, for_ocr: bool = False) -> Path:
    folder = "pages_ocr" if for_ocr else "pages"
    return document_dir(document_id) / folder / f"{page_number:04d}.jpg"


def ensure_parent(path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def delete_document_files(document_id: UUID) -> None:
    path = files_root() / str(document_id)
    if path.exists() and path.is_dir():
        shutil.rmtree(path, ignore_errors=True)
