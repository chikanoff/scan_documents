from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from uuid import UUID

from pydantic import ValidationError

from app.models.document import DocumentType, OcrEngine
from app.ocr.chandra import ChandraClient
from app.ocr.json_utils import extract_json_object
from app.ocr.openrouter import OpenRouterClient
from app.ocr.progress import ProgressReporter
from app.ocr.render import render_document_pages
from app.templates.detect import detect_document_type
from app.templates.registry import get_template


@dataclass
class PageResult:
    page_number: int
    image_path: Path
    ocr_image_path: Path
    html: str | None


@dataclass
class PipelineResult:
    document_type: DocumentType
    ocr_engine: OcrEngine | None
    json_engine: OcrEngine | None
    result_json: dict[str, Any] | None
    validation_errors: list[str]
    pages: list[PageResult]
    error_message: str | None = None
    # Kept for workers that still read .engine
    engine: OcrEngine | None = field(init=False, default=None)

    def __post_init__(self) -> None:
        self.engine = self.json_engine or self.ocr_engine


def _parse_page_json(raw: str, template) -> dict[str, Any]:
    data = extract_json_object(raw)
    model = template.schema_model()
    return model.model_validate(data).model_dump(mode="json")


def process_document(
    document_id: UUID,
    source_path: Path,
    progress: ProgressReporter | None = None,
) -> PipelineResult:
    """Chandra: картинка → HTML. OpenRouter: HTML → JSON (запасной путь — картинки → JSON)."""
    report = progress.emit if progress else (lambda *a, **k: None)

    chandra = ChandraClient()
    openrouter = OpenRouterClient()

    report("Начало обработки файла", progress=2, step="start")
    report(f"Рендер страниц: {source_path.name}", progress=5, step="render")
    rendered = render_document_pages(document_id, source_path)
    page_count = len(rendered)
    report(f"Страниц к обработке: {page_count}", progress=8, step="render")

    pages: list[PageResult] = []
    chandra_ok = chandra.health().startswith("ok")
    report(
        f"Chandra: {'доступна' if chandra_ok else chandra.health()}",
        progress=10,
        step="chandra_health",
    )

    if chandra_ok:
        ocr_error: str | None = None
        for index, (page_number, preview, ocr_path) in enumerate(rendered):
            # OCR занимает основную долю прогресса: 10% → 55%
            pct = 10 + int((index / max(page_count, 1)) * 45)
            report(
                f"Chandra OCR: страница {page_number}/{page_count}",
                progress=pct,
                step="ocr",
                ocr_engine=OcrEngine.chandra,
            )
            html = None
            try:
                html = chandra.ocr_image_to_html(ocr_path)
                html_len = len(html or "")
                report(
                    f"Страница {page_number}: HTML получен ({html_len} символов)",
                    progress=10 + int(((index + 1) / max(page_count, 1)) * 45),
                    step="ocr",
                    ocr_engine=OcrEngine.chandra,
                )
            except Exception as exc:  # noqa: BLE001
                ocr_error = f"Chandra OCR failed on page {page_number}: {exc}"
                report(ocr_error, progress=None, step="ocr", level="error")
            pages.append(PageResult(page_number, preview, ocr_path, html))

        if not any(page.html for page in pages):
            report(
                "Chandra не дала HTML — запасной путь: OpenRouter по картинкам",
                progress=60,
                step="fallback",
                level="warning",
            )
            return _fallback_openrouter_images(
                pages=pages,
                openrouter=openrouter,
                reason=ocr_error or "Chandra вернула пустой HTML",
                progress=progress,
                ocr_engine=OcrEngine.chandra,
            )
    else:
        for page_number, preview, ocr_path in rendered:
            pages.append(PageResult(page_number, preview, ocr_path, None))
        report(
            "Chandra недоступна — запасной путь: OpenRouter по картинкам",
            progress=60,
            step="fallback",
            level="warning",
        )
        return _fallback_openrouter_images(
            pages=pages,
            openrouter=openrouter,
            reason=f"Chandra unavailable: {chandra.health()}",
            progress=progress,
            ocr_engine=None,
        )

    first_html = next((p.html for p in pages if p.html), "") or ""
    doc_type = detect_document_type(first_html)
    report(
        f"Автодетект типа: {doc_type.value}",
        progress=58,
        step="detect",
        ocr_engine=OcrEngine.chandra,
    )

    if doc_type == DocumentType.unknown:
        return PipelineResult(
            document_type=DocumentType.unknown,
            ocr_engine=OcrEngine.chandra,
            json_engine=None,
            result_json=None,
            validation_errors=["Тип документа не распознан"],
            pages=pages,
        )

    template = get_template(doc_type)
    if template is None:
        return PipelineResult(
            document_type=doc_type,
            ocr_engine=OcrEngine.chandra,
            json_engine=None,
            result_json=None,
            validation_errors=["Нет шаблона для типа"],
            pages=pages,
        )

    if not openrouter.enabled:
        report(
            "OPENROUTER_API_KEY не задан — HTML→JSON невозможен",
            progress=60,
            step="json",
            level="error",
            ocr_engine=OcrEngine.chandra,
        )
        return PipelineResult(
            document_type=doc_type,
            ocr_engine=OcrEngine.chandra,
            json_engine=None,
            result_json=None,
            validation_errors=[
                "HTML получен через Chandra, но OPENROUTER_API_KEY не задан — JSON собрать нельзя"
            ],
            pages=pages,
            error_message="Нет OpenRouter для HTML→JSON",
        )

    html_pages = [p for p in pages if p.html]
    page_payloads: list[dict[str, Any]] = []
    parse_errors: list[str] = []
    for index, page in enumerate(html_pages):
        pct = 60 + int((index / max(len(html_pages), 1)) * 25)
        report(
            f"OpenRouter HTML→JSON: страница {page.page_number}",
            progress=pct,
            step="html_to_json",
            ocr_engine=OcrEngine.chandra,
            json_engine=OcrEngine.openrouter,
        )
        try:
            raw = openrouter.html_to_json(
                html=page.html or "",
                prompt=template.json_prompt(),
                schema_hint=template.schema_hint(),
            )
            page_payloads.append(_parse_page_json(raw, template))
            report(
                f"Страница {page.page_number}: JSON из HTML готов",
                progress=60 + int(((index + 1) / max(len(html_pages), 1)) * 25),
                step="html_to_json",
                json_engine=OcrEngine.openrouter,
            )
        except Exception as exc:  # noqa: BLE001
            parse_errors.append(f"Страница {page.page_number}: {exc}")
            report(
                f"Страница {page.page_number}: ошибка HTML→JSON — {exc}",
                step="html_to_json",
                level="warning",
            )

    if not page_payloads:
        report(
            "HTML→JSON не удался — запасной путь: OpenRouter по картинкам",
            progress=88,
            step="fallback",
            level="warning",
        )
        return _fallback_openrouter_images(
            pages=pages,
            openrouter=openrouter,
            preferred_type=doc_type,
            reason="; ".join(parse_errors) or "Не удалось собрать JSON из HTML",
            progress=progress,
            ocr_engine=OcrEngine.chandra,
        )

    report("Склейка страниц и проверка схемы", progress=88, step="merge")
    merged = template.merge_pages(page_payloads)
    try:
        merged = template.schema_model().model_validate(merged).model_dump(mode="json")
    except ValidationError as exc:
        report(f"Схема после склейки не прошла: {exc}", step="merge", level="warning")
        return _fallback_openrouter_images(
            pages=pages,
            openrouter=openrouter,
            preferred_type=doc_type,
            reason=f"Схема после склейки: {exc}",
            progress=progress,
            ocr_engine=OcrEngine.chandra,
        )

    validation_errors = template.validate(merged)
    if validation_errors:
        report(
            f"Проверки не прошли ({len(validation_errors)}): пробуем OpenRouter по картинкам",
            progress=90,
            step="validate",
            level="warning",
        )
        fallback = _fallback_openrouter_images(
            pages=pages,
            openrouter=openrouter,
            preferred_type=doc_type,
            reason="Проверки HTML→JSON не прошли",
            progress=progress,
            ocr_engine=OcrEngine.chandra,
        )
        if fallback.result_json is not None:
            return fallback
        report("Оставляем JSON из HTML с пометкой «нужна проверка»", progress=98, step="done")
        return PipelineResult(
            document_type=doc_type,
            ocr_engine=OcrEngine.chandra,
            json_engine=OcrEngine.openrouter,
            result_json=merged,
            validation_errors=validation_errors,
            pages=pages,
            error_message="; ".join(parse_errors) if parse_errors else None,
        )

    report("Готово: Chandra OCR + OpenRouter JSON", progress=100, step="done")
    return PipelineResult(
        document_type=doc_type,
        ocr_engine=OcrEngine.chandra,
        json_engine=OcrEngine.openrouter,
        result_json=merged,
        validation_errors=[],
        pages=pages,
    )


def _fallback_openrouter_images(
    *,
    pages: list[PageResult],
    openrouter: OpenRouterClient,
    preferred_type: DocumentType | None = None,
    reason: str,
    progress: ProgressReporter | None = None,
    ocr_engine: OcrEngine | None = None,
) -> PipelineResult:
    report = progress.emit if progress else (lambda *a, **k: None)

    if not openrouter.enabled:
        report(reason, step="fallback", level="error")
        return PipelineResult(
            document_type=preferred_type or DocumentType.unknown,
            ocr_engine=ocr_engine,
            json_engine=None,
            result_json=None,
            validation_errors=[reason, "OpenRouter недоступен: нет OPENROUTER_API_KEY"],
            pages=pages,
            error_message=reason,
        )

    candidates: list[DocumentType] = []
    if preferred_type and preferred_type != DocumentType.unknown:
        candidates = [preferred_type]
    else:
        candidates = [DocumentType.weighing_sheet_306, DocumentType.cash_receipt]

    image_paths = [p.ocr_image_path for p in pages]
    last_error = reason
    for doc_type in candidates:
        template = get_template(doc_type)
        if template is None:
            continue
        report(
            f"OpenRouter: картинки → JSON как {doc_type.value}",
            progress=92,
            step="images_to_json",
            json_engine=OcrEngine.openrouter,
            ocr_engine=ocr_engine,
        )
        try:
            raw = openrouter.images_to_json(
                image_paths=image_paths,
                prompt=template.json_prompt(),
                schema_hint=template.schema_hint(),
            )
            data = _parse_page_json(raw, template)
            merged = template.merge_pages([data])
            merged = template.schema_model().model_validate(merged).model_dump(mode="json")
            errors = template.validate(merged)
            report(
                f"OpenRouter по картинкам: готово ({'с замечаниями' if errors else 'ок'})",
                progress=100,
                step="done",
                json_engine=OcrEngine.openrouter,
            )
            return PipelineResult(
                document_type=doc_type,
                ocr_engine=ocr_engine,
                json_engine=OcrEngine.openrouter,
                result_json=merged,
                validation_errors=errors,
                pages=pages,
                error_message=reason if errors else None,
            )
        except Exception as exc:  # noqa: BLE001
            last_error = f"{reason}; OpenRouter {doc_type.value}: {exc}"
            report(last_error, step="images_to_json", level="error")

    return PipelineResult(
        document_type=preferred_type or DocumentType.unknown,
        ocr_engine=ocr_engine,
        json_engine=OcrEngine.openrouter if openrouter.enabled else None,
        result_json=None,
        validation_errors=[last_error],
        pages=pages,
        error_message=last_error,
    )
