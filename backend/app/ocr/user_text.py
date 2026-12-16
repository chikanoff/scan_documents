"""Тексты, которые видит пользователь. Технические подробности остаются в логах воркера."""

from __future__ import annotations

import httpx
from pydantic import ValidationError

from app.models.document import DocumentType


def type_name(doc_type: DocumentType) -> str:
    if doc_type == DocumentType.weighing_sheet_306:
        return "ведомость 306-АПК"
    if doc_type == DocumentType.cash_receipt:
        return "кассовый чек"
    return "неизвестный тип"


def explain_failure(exc: BaseException) -> str:
    if isinstance(exc, httpx.ConnectError):
        return "Не удалось подключиться к сервису распознавания."
    if isinstance(exc, httpx.TimeoutException):
        return "Сервис распознавания слишком долго не отвечал."
    if isinstance(exc, httpx.HTTPStatusError):
        code = exc.response.status_code
        if code in (401, 403):
            return "Сервис распознавания не принял запрос. Обратитесь к администратору."
        if code == 429:
            return "Сервис распознавания перегружен. Попробуйте ещё раз через несколько минут."
        if code >= 500:
            return "Сервис распознавания временно не работает. Попробуйте ещё раз позже."
        return "Сервис распознавания не смог обработать документ."
    if isinstance(exc, ValidationError):
        return "Распознанный текст не удалось разложить в таблицу."
    if isinstance(exc, TimeoutError):
        return "Обработка заняла слишком много времени."
    text = str(exc).strip()
    if "OPENROUTER_API_KEY" in text or text == "Запасной сервис распознавания не настроен.":
        return "Запасной сервис распознавания не настроен. Обратитесь к администратору."
    if not text or _looks_technical(text):
        return "Не удалось обработать документ. Попробуйте загрузить его ещё раз."
    return text


def _looks_technical(text: str) -> bool:
    lowered = text.lower()
    markers = (
        "traceback",
        "exception",
        "error:",
        "httpx",
        "connecterror",
        "sqlalchemy",
        "validation error",
        "pydantic",
    )
    return any(marker in lowered for marker in markers)
