from __future__ import annotations

import json
import os
import sys
import tempfile
from pathlib import Path
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ["FILES_DIR"] = tempfile.mkdtemp()

from app.core.config import get_settings

get_settings.cache_clear()

from app.ocr.chandra import ChandraClient
from app.ocr.json_utils import extract_json_object
from app.ocr.render import render_document_pages
from app.templates.cash_receipt.template import CashReceiptTemplate
from app.templates.detect import detect_document_type

src = Path(r"D:\work\scan_receipts\receipts_example\photo_1_2026-12-11_09-25-14.jpg")
pages = render_document_pages(uuid4(), src)
client = ChandraClient()
html = client.ocr_image_to_html(pages[0][2])
print("html_len", len(html))
print("type", detect_document_type(html))
template = CashReceiptTemplate()
raw = client.html_to_json(html=html, prompt=template.json_prompt(), schema_hint=template.schema_hint())
print("raw_len", len(raw))
print("raw_preview", raw[:800])
try:
    data = extract_json_object(raw)
    print("parsed keys", data.keys())
    model = template.schema_model().model_validate(data)
    dumped = model.model_dump(mode="json")
    print(json.dumps(dumped, ensure_ascii=False, indent=2)[:1500])
    print("validation", template.validate(dumped))
except Exception as exc:
    print("FAIL", type(exc), exc)
