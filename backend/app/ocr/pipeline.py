from __future__ import annotations

import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, TypeVar
from uuid import UUID

from pydantic import ValidationError

from app.core.config import get_settings
from app.models.document import DocumentType, OcrEngine
from app.ocr.chandra import ChandraClient
from app.ocr.json_utils import extract_json_object
from app.ocr.openrouter import OpenRouterClient
from app.ocr.progress import ProgressReporter
from app.ocr.render import render_document_pages
from app.ocr.slots import ChandraSlot
from app.templates.detect import detect_document_type
from app.templates.registry import get_template

_T = TypeVar("_T")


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


def _run_ordered(items: list[_T], fn: Callable[[_T], Any], workers: int) -> list[Any]:
    if not items:
        return []
    pool_size = max(1, min(workers, len(items)))
    if pool_size == 1:
        return [fn(item) for item in items]
    results: list[Any] = [None] * len(items)
    with ThreadPoolExecutor(max_workers=pool_size) as pool:
        futures = {pool.submit(fn, item): index for index, item in enumerate(items)}
        for future in as_completed(futures):
            results[futures[future]] = future.result()
    return results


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
    page_workers = max(1, get_settings().chandra_parallel)
    report(
        f"Страниц к обработке: {page_count}, одновременно до {page_workers}",
        progress=8,
        step="render",
    )

    pages: list[PageResult] = []
    chandra_ok = chandra.health().startswith("ok")
    report(
        f"Chandra: {'доступна' if chandra_ok else chandra.health()}",
        progress=10,
        step="chandra_health",
    )

    if chandra_ok:
        ocr_done = 0
        ocr_lock = threading.Lock()

        def ocr_page(item: tuple[int, Path, Path]) -> tuple[PageResult, str | None]:
            nonlocal ocr_done
            page_number, preview, ocr_path = item
            html = None
            error = None
            try:
                with ChandraSlot(page_workers):
                    report(
                        f"Chandra OCR: страница {page_number}/{page_count}",
                        step="ocr",
                        ocr_engine=OcrEngine.chandra,
                    )
                    html = chandra.ocr_image_to_html(ocr_path)
            except Exception as exc:  # noqa: BLE001
                error = f"Chandra OCR failed on page {page_number}: {exc}"
            with ocr_lock:
                ocr_done += 1
                pct = 10 + int((ocr_done / max(page_count, 1)) * 45)
            if error:
                report(error, progress=pct, step="ocr", level="error")
            else:
                report(
                    f"Страница {page_number}: HTML получен ({len(html or '')} символов)",
                    progress=pct,
                    step="ocr",
                    ocr_engine=OcrEngine.chandra,
                )
            return PageResult(page_number, preview, ocr_path, html), error

        ocr_results = _run_ordered(rendered, ocr_page, page_workers)
        pages = [item[0] for item in ocr_results]
        ocr_errors = [item[1] for item in ocr_results if item[1]]
        ocr_error = "; ".join(ocr_errors) if ocr_errors else None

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
    json_done = 0
    json_lock = threading.Lock()

    def page_to_json(page: PageResult) -> tuple[dict[str, Any] | None, str | None]:
        nonlocal json_done
        report(
            f"OpenRouter HTML→JSON: страница {page.page_number}",
            step="html_to_json",
            ocr_engine=OcrEngine.chandra,
            json_engine=OcrEngine.openrouter,
        )
        payload = None
        error = None
        try:
            raw = openrouter.html_to_json(
                html=page.html or "",
                prompt=template.json_prompt(),
                schema_hint=template.schema_hint(),
            )
            payload = _parse_page_json(raw, template)
        except Exception as exc:  # noqa: BLE001
            error = f"Страница {page.page_number}: {exc}"
        with json_lock:
            json_done += 1
            pct = 60 + int((json_done / max(len(html_pages), 1)) * 25)
        if error:
            report(
                f"Страница {page.page_number}: ошибка HTML→JSON — {error.split(': ', 1)[-1]}",
                progress=pct,
                step="html_to_json",
                level="warning",
            )
        else:
            report(
                f"Страница {page.page_number}: JSON из HTML готов",
                progress=pct,
                step="html_to_json",
                json_engine=OcrEngine.openrouter,
            )
        return payload, error

    json_results = _run_ordered(html_pages, page_to_json, page_workers)
    page_payloads = [item[0] for item in json_results if item[0] is not None]
    parse_errors = [item[1] for item in json_results if item[1]]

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
