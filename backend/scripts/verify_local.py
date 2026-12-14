"""Offline checks for templates, render and Chandra health."""

from __future__ import annotations

import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.ocr.chandra import ChandraClient
from app.ocr.render import render_document_pages
from app.templates.cash_receipt.validate import validate_receipt
from app.templates.detect import detect_document_type
from app.templates.weighing_sheet_306.merge import merge_weighing_pages
from app.templates.weighing_sheet_306.validate import validate_weighing


def test_detect() -> None:
    weighing_html = "<p>ВЕДОМОСТЬ № 376 взвешивания животных 306-АПК живая масса</p>"
    receipt_html = "<p>Платежный документ УНП 790254859 ИТОГО К ОПЛАТЕ 54.00 BYN</p>"
    assert detect_document_type(weighing_html).value == "weighing_sheet_306"
    assert detect_document_type(receipt_html).value == "cash_receipt"
    print("detect: ok")


def test_validate_receipt() -> None:
    data = {
        "unp": "790254859",
        "uid": "A8CC5D015538671C2ADB300A",
        "total_amount": 54.0,
        "items": [
            {
                "name": "АИ-95",
                "quantity": 20,
                "unit_price": 2.7,
                "amount": 54.0,
            }
        ],
    }
    errors = validate_receipt(data)
    assert errors == [], errors
    print("receipt validate: ok")


def test_validate_weighing() -> None:
    page1 = {
        "organization": 'ОАО "УльяновскоеАгро"',
        "statement_number": "376",
        "rows": [
            {
                "inventory_number": "17781017,7",
                "heads": 1,
                "weight_previous_kg": 272,
                "weight_current_kg": 281,
                "gain_kg": 9,
            }
        ],
    }
    page2 = {
        "total_heads": 1,
        "total_weight_previous_kg": 272,
        "total_weight_current_kg": 281,
        "total_gain_kg": 9,
        "rows": [],
    }
    merged = merge_weighing_pages([page1, page2])
    errors = validate_weighing(merged)
    assert errors == [], errors
    print("weighing validate/merge: ok")


def test_render_samples() -> None:
    repo = ROOT.parent
    receipt = next((repo / "receipts_example").glob("*.jpg"))
    weighing = next((repo / "apk_306_example").glob("*.pdf"))
    with tempfile.TemporaryDirectory() as tmp:
        import os
        from uuid import uuid4

        os.environ["FILES_DIR"] = tmp
        from app.core.config import get_settings

        get_settings.cache_clear()
        doc_id = uuid4()
        pages = render_document_pages(doc_id, receipt)
        assert len(pages) == 1
        pages_pdf = render_document_pages(uuid4(), weighing)
        assert len(pages_pdf) >= 1
        print(f"render: ok receipt=1 pdf_pages={len(pages_pdf)}")


def test_chandra_health() -> None:
    status = ChandraClient().health()
    print(f"chandra: {status}")


def main() -> None:
    test_detect()
    test_validate_receipt()
    test_validate_weighing()
    test_render_samples()
    test_chandra_health()
    print("all local checks passed")


if __name__ == "__main__":
    main()
