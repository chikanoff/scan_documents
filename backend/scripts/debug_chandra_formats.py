from __future__ import annotations

import base64
import mimetypes
import os
import sys
import tempfile
from pathlib import Path
from uuid import uuid4

import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.environ["FILES_DIR"] = tempfile.mkdtemp()

from app.core.config import get_settings

get_settings.cache_clear()

from app.ocr.chandra import ChandraClient
from app.ocr.prompts import OCR_PROMPT
from app.ocr.render import render_document_pages

src = Path(r"D:\work\scan_receipts\receipts_example\photo_1_2026-12-11_09-25-14.jpg")
pages = render_document_pages(uuid4(), src)
ocr_path = pages[0][2]
client = ChandraClient()
mime = mimetypes.guess_type(str(ocr_path))[0] or "image/jpeg"
encoded = base64.b64encode(ocr_path.read_bytes()).decode("ascii")
data_url = f"data:{mime};base64,{encoded}"

formats = [
    (
        "image_then_text",
        [
            {"type": "image_url", "image_url": {"url": data_url}},
            {"type": "text", "text": OCR_PROMPT},
        ],
    ),
    (
        "text_then_image",
        [
            {"type": "text", "text": OCR_PROMPT},
            {"type": "image_url", "image_url": {"url": data_url}},
        ],
    ),
    (
        "short_prompt",
        [
            {"type": "image_url", "image_url": {"url": data_url}},
            {"type": "text", "text": "OCR this image to HTML."},
        ],
    ),
    (
        "image_url_string",
        [
            {"type": "image_url", "image_url": data_url},
            {"type": "text", "text": "OCR this image to HTML."},
        ],
    ),
]

for name, content in formats:
    payload = {
        "model": client._model_name(),
        "temperature": 0,
        "max_tokens": 2048,
        "messages": [{"role": "user", "content": content}],
    }
    with httpx.Client(timeout=180.0) as http:
        response = http.post(f"{client.base_url}/chat/completions", json=payload)
        data = response.json()
    message = data["choices"][0]["message"]
    content_text = message.get("content") or ""
    reasoning = message.get("reasoning_content") or ""
    print(
        name,
        "status",
        response.status_code,
        "content_len",
        len(content_text),
        "reasoning_len",
        len(reasoning),
        "finish",
        data["choices"][0].get("finish_reason"),
        "usage",
        data.get("usage"),
    )
    preview = content_text or reasoning
    if preview:
        print("PREVIEW", preview[:400].replace("\n", " "))
        break
