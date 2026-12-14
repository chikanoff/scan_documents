from __future__ import annotations

from io import BytesIO
from typing import Any

from openpyxl import Workbook

from app.models.document import DocumentType


def build_xlsx_bytes(document_type: DocumentType | None, data: dict[str, Any] | None) -> bytes:
    wb = Workbook()
    header_ws = wb.active
    header_ws.title = "Шапка"
    rows_ws = wb.create_sheet("Строки")

    if not data:
        header_ws.append(["Пусто"])
        buffer = BytesIO()
        wb.save(buffer)
        return buffer.getvalue()

    if document_type == DocumentType.weighing_sheet_306:
        _weighing(header_ws, rows_ws, data)
    elif document_type == DocumentType.cash_receipt:
        _receipt(header_ws, rows_ws, data)
    else:
        header_ws.append(["ключ", "значение"])
        for key, value in data.items():
            if key in {"rows", "items"}:
                continue
            header_ws.append([key, str(value)])
        rows_ws.append(["сырой JSON ключ rows/items отсутствует или неизвестен"])

    buffer = BytesIO()
    wb.save(buffer)
    return buffer.getvalue()


def _weighing(header_ws, rows_ws, data: dict[str, Any]) -> None:
    fields = [
        ("organization", "Организация"),
        ("department", "Подразделение"),
        ("statement_number", "Номер ведомости"),
        ("statement_date", "Дата"),
        ("animal_group", "Вид/группа"),
        ("assigned_to", "Закреплены"),
        ("previous_weighing_date", "Дата предыдущего взвешивания"),
        ("total_heads", "Итого голов"),
        ("total_weight_previous_kg", "Итого масса ранее"),
        ("total_weight_current_kg", "Итого масса сейчас"),
        ("total_gain_kg", "Итого прирост"),
        ("total_gain_reported", "Всего прироста"),
        ("average_gain_per_head", "Средний прирост"),
        ("zootechnician", "Зоотехник"),
        ("farm_manager", "Зав. фермой"),
        ("responsible_person", "МОЛ"),
        ("accountant", "Бухгалтер"),
    ]
    header_ws.append(["Поле", "Значение"])
    for key, title in fields:
        header_ws.append([title, data.get(key)])

    rows_ws.append(
        [
            "Инвентарный номер",
            "Голов",
            "Масса ранее",
            "Масса сейчас",
            "Прирост",
        ]
    )
    for row in data.get("rows") or []:
        rows_ws.append(
            [
                row.get("inventory_number"),
                row.get("heads"),
                row.get("weight_previous_kg"),
                row.get("weight_current_kg"),
                row.get("gain_kg"),
            ]
        )


def _receipt(header_ws, rows_ws, data: dict[str, Any]) -> None:
    fields = [
        ("organization", "Организация"),
        ("address", "Адрес"),
        ("unp", "УНП"),
        ("rn_skko", "РН СККО"),
        ("payment_document_number", "Платежный документ"),
        ("total_vat", "Итого НДС"),
        ("total_amount", "Итого к оплате"),
        ("payment_method", "Оплата"),
        ("cash_tendered", "Внесено"),
        ("change", "Сдача"),
        ("cashier", "Кассир"),
        ("datetime", "Дата/время"),
        ("uid", "УИ"),
        ("cash_document_number", "Кассовый документ"),
        ("card_mask", "Карта"),
        ("rrn", "RRN"),
        ("bonuses", "Бонусы"),
        ("currency", "Валюта"),
    ]
    header_ws.append(["Поле", "Значение"])
    for key, title in fields:
        header_ws.append([title, data.get(key)])

    rows_ws.append(
        ["Название", "Кол-во", "Ед.", "Цена", "Сумма", "НДС за ед.", "Ставка НДС"]
    )
    for item in data.get("items") or []:
        rows_ws.append(
            [
                item.get("name"),
                item.get("quantity"),
                item.get("unit"),
                item.get("unit_price"),
                item.get("amount"),
                item.get("vat_per_unit"),
                item.get("vat_rate"),
            ]
        )
