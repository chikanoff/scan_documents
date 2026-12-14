from __future__ import annotations

from pathlib import Path

import pymupdf
from PIL import Image

from app.core.config import get_settings
from app.core.storage import ensure_parent, page_image_path


IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".bmp"}


def _save_preview_and_ocr(
    image: Image.Image,
    document_id,
    page_number: int,
) -> tuple[Path, Path]:
    settings = get_settings()
    preview = image.convert("RGB")
    preview_path = ensure_parent(page_image_path(document_id, page_number, for_ocr=False))
    preview.save(preview_path, format="JPEG", quality=90)

    ocr = preview.copy()
    max_side = settings.ocr_max_long_side
    w, h = ocr.size
    long_side = max(w, h)
    if long_side > max_side:
        scale = max_side / long_side
        ocr = ocr.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS)

    ocr_path = ensure_parent(page_image_path(document_id, page_number, for_ocr=True))
    ocr.save(ocr_path, format="JPEG", quality=85)
    return preview_path, ocr_path


def render_document_pages(document_id, source_path: Path) -> list[tuple[int, Path, Path]]:
    suffix = source_path.suffix.lower()
    results: list[tuple[int, Path, Path]] = []

    if suffix in IMAGE_SUFFIXES:
        with Image.open(source_path) as image:
            preview, ocr = _save_preview_and_ocr(image, document_id, 1)
        results.append((1, preview, ocr))
        return results

    if suffix != ".pdf":
        raise ValueError(f"Неподдерживаемый формат файла: {suffix}")

    doc = pymupdf.open(source_path)
    try:
        for index, page in enumerate(doc, start=1):
            # High-res raster for preview; OCR copy is resized separately.
            pix = page.get_pixmap(matrix=pymupdf.Matrix(2, 2), alpha=False)
            image = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            preview, ocr = _save_preview_and_ocr(image, document_id, index)
            results.append((index, preview, ocr))
    finally:
        doc.close()
    return results
