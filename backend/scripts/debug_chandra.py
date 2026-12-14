from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
import sys

sys.path.insert(0, str(ROOT))

os.environ["FILES_DIR"] = tempfile.mkdtemp()

from app.core.config import get_settings

get_settings.cache_clear()

from app.ocr.chandra import ChandraClient
from app.ocr.render import render_document_pages

src = Path(r"D:\work\scan_receipts\receipts_example\photo_1_2026-12-11_09-25-14.jpg")
pages = render_document_pages(uuid4(), src)
ocr_path = pages[0][2]
print("ocr_path", ocr_path, ocr_path.stat().st_size)

client = ChandraClient()
print("health", client.health())
print("model", client._model_name())

import base64
import mimetypes
import httpx

from app.ocr.prompts import OCR_PROMPT

mime = mimetypes.guess_type(str(ocr_path))[0] or "image/jpeg"
encoded = base64.b64encode(ocr_path.read_bytes()).decode("ascii")
data_url = f"data:{mime};base64,{encoded}"
payload = {
    "model": client._model_name(),
    "temperature": 0,
    "max_tokens": 8192,
    "stream": False,
    "messages": [
        {
            "role": "user",
            "content": [
                {"type": "image_url", "image_url": {"url": data_url}},
                {"type": "text", "text": OCR_PROMPT},
            ],
        }
    ],
}
with httpx.Client(timeout=300.0) as http:
    response = http.post(
        f"{client.base_url}/chat/completions",
        headers={"Content-Type": "application/json"},
        json=payload,
    )
    print("status", response.status_code)
    data = response.json()
    Path(tempfile.gettempdir(), "chandra_raw.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2)[:20000],
        encoding="utf-8",
    )
    print("keys", list(data.keys()))
    choice = (data.get("choices") or [{}])[0]
    print("choice keys", choice.keys())
    message = choice.get("message") or {}
    print("message keys", message.keys())
    content = message.get("content")
    print("content type", type(content))
    print("content preview", repr(content)[:1000] if content is not None else None)
    print("finish_reason", choice.get("finish_reason"))
