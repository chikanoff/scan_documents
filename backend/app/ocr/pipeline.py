from __future__ import annotations

import logging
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
from app.ocr.user_text import explain_failure, type_name
from app.templates.detect import detect_document_type
from app.templates.registry import get_template

_T = TypeVar("_T")
logger = logging.getLogger(__name__)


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
    report(f"Подготовка страниц: {source_path.name}", progress=5, step="render")
    rendered = render_document_pages(document_id, source_path)
    page_count = len(rendered)
    page_workers = max(1, get_settings().chandra_parallel)
    report(f"В файле страниц: {page_count}", progress=8, step="render")

    pages: list[PageResult] = []
    chandra_status = chandra.health()
    chandra_ok = chandra_status.startswith("ok")
    report(
        "Сервис распознавания доступен" if chandra_ok else "Сервис распознавания не отвечает",
        progress=10,
        step="chandra_health",
        level="info" if chandra_ok else "warning",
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
                        f"Читаем страницу {page_number} из {page_count}",
                        step="ocr",
                        ocr_engine=OcrEngine.chandra,
                    )
                    html = chandra.ocr_image_to_html(ocr_path)
            except Exception as exc:  # noqa: BLE001
                logger.warning("Не удалось прочитать страницу %s", page_number, exc_info=exc)
                error = f"Страница {page_number}: не удалось прочитать текст"
            with ocr_lock:
                ocr_done += 1
                pct = 10 + int((ocr_done / max(page_count, 1)) * 45)
            if error:
                report(error, progress=pct, step="ocr", level="error")
            else:
                report(
                    f"Страница {page_number} прочитана",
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
                "Текст со страниц не прочитался. Пробуем запасной способ.",
                progress=60,
                step="fallback",
                level="warning",
            )
            return _fallback_openrouter_images(
                pages=pages,
                openrouter=openrouter,
                reason=ocr_error or "Не удалось прочитать текст со страниц.",
                progress=progress,
                ocr_engine=OcrEngine.chandra,
            )
    else:
        for page_number, preview, ocr_path in rendered:
            pages.append(PageResult(page_number, preview, ocr_path, None))
        report(
            "Сервис распознавания не отвечает. Пробуем запасной способ.",
            progress=60,
            step="fallback",
            level="warning",
        )
        return _fallback_openrouter_images(
            pages=pages,
            openrouter=openrouter,
            reason="Сервис распознавания не отвечает.",
            progress=progress,
            ocr_engine=None,
        )

    first_html = next((p.html for p in pages if p.html), "") or ""
    doc_type = detect_document_type(first_html)
    report(
        f"Тип документа: {type_name(doc_type)}",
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
            validation_errors=["Для этого документа нет правил разбора."],
            pages=pages,
        )

    if not openrouter.enabled:
        report(
            "Запасной сервис не настроен, таблицу собрать нельзя.",
            progress=60,
            step="json",
            level="error",
            ocr_engine=OcrEngine.chandra,
        )
        message = (
            "Текст страниц прочитан, но собрать таблицу нельзя: "
            "запасной сервис не настроен. Обратитесь к администратору."
        )
        return PipelineResult(
            document_type=doc_type,
            ocr_engine=OcrEngine.chandra,
            json_engine=None,
            result_json=None,
            validation_errors=[message],
            pages=pages,
            error_message=message,
        )

    html_pages = [p for p in pages if p.html]
    json_done = 0
    json_lock = threading.Lock()

    def page_to_json(page: PageResult) -> tuple[dict[str, Any] | None, str | None]:
        nonlocal json_done
        report(
            f"Собираем таблицу со страницы {page.page_number}",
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
            logger.warning(
                "Не удалось собрать таблицу со страницы %s",
                page.page_number,
                exc_info=exc,
            )
            error = f"Страница {page.page_number}: {explain_failure(exc)}"
        with json_lock:
            json_done += 1
            pct = 60 + int((json_done / max(len(html_pages), 1)) * 25)
        if error:
            report(error, progress=pct, step="html_to_json", level="warning")
        else:
            report(
                f"Страница {page.page_number}: таблица собрана",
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
            "Собрать таблицу из текста не удалось. Пробуем запасной способ.",
            progress=88,
            step="fallback",
            level="warning",
        )
        return _fallback_openrouter_images(
            pages=pages,
            openrouter=openrouter,
            preferred_type=doc_type,
            reason="Не удалось собрать таблицу из текста страниц.",
            progress=progress,
            ocr_engine=OcrEngine.chandra,
        )

    report("Склейка страниц и проверка схемы", progress=88, step="merge")
    merged = template.merge_pages(page_payloads)
    try:
        merged = template.schema_model().model_validate(merged).model_dump(mode="json")
    except ValidationError:
        logger.warning("Собранная таблица не прошла проверку схемы", exc_info=True)
        report(
            "Собранная таблица получилась неполной. Пробуем прочитать документ ещё раз.",
            step="merge",
            level="warning",
        )
        return _fallback_openrouter_images(
            pages=pages,
            openrouter=openrouter,
            preferred_type=doc_type,
            reason="Собранная таблица получилась неполной.",
            progress=progress,
            ocr_engine=OcrEngine.chandra,
        )

    validation_errors = template.validate(merged)
    if validation_errors:
        report(
            f"В таблице есть несостыковки ({len(validation_errors)}). Оставляем её для сверки с бланком.",
            progress=98,
            step="validate",
            level="warning",
        )
        return PipelineResult(
            document_type=doc_type,
            ocr_engine=OcrEngine.chandra,
            json_engine=OcrEngine.openrouter,
            result_json=merged,
            validation_errors=validation_errors,
            pages=pages,
            error_message=None,
        )

    report("Документ распознан", progress=100, step="done")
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
        message = (
            f"{reason.rstrip()} Запасной сервис не настроен, обратитесь к администратору."
        )
        report(message, step="fallback", level="error")
        return PipelineResult(
            document_type=preferred_type or DocumentType.unknown,
            ocr_engine=ocr_engine,
            json_engine=None,
            result_json=None,
            validation_errors=[message],
            pages=pages,
            error_message=message,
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
            f"Запасной способ: читаем документ как {type_name(doc_type)}",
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
                "Документ распознан, числа лучше сверить с бланком."
                if errors
                else "Документ распознан",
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
                error_message=None,
            )
        except Exception as exc:  # noqa: BLE001
            logger.warning("Запасной способ не прочитал документ как %s", doc_type.value, exc_info=exc)
            last_error = (
                f"{reason.rstrip()} Запасной способ тоже не смог прочитать документ."
            )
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
