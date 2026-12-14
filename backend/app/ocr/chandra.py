from __future__ import annotations

import base64
import mimetypes
from pathlib import Path
from typing import Any

import httpx

from app.core.config import get_settings
from app.ocr.prompts import OCR_PROMPT


class ChandraClient:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.base_url = self.settings.chandra_base_url.rstrip("/")

    def _headers(self) -> dict[str, str]:
        return {"Content-Type": "application/json"}

    def health(self) -> str:
        try:
            with httpx.Client(timeout=5.0) as client:
                response = client.get(f"{self.base_url}/models", headers=self._headers())
                if response.status_code < 400:
                    return "ok"
                return f"error:{response.status_code}"
        except Exception as exc:  # noqa: BLE001
            return f"unavailable:{exc.__class__.__name__}"

    def _model_name(self) -> str | None:
        if self.settings.chandra_model:
            return self.settings.chandra_model
        try:
            with httpx.Client(timeout=10.0) as client:
                response = client.get(f"{self.base_url}/models", headers=self._headers())
                response.raise_for_status()
                data = response.json()
                models = data.get("data") or []
                if models:
                    return models[0].get("id")
        except Exception:  # noqa: BLE001
            return None
        return None

    def chat(
        self,
        *,
        messages: list[dict[str, Any]],
        temperature: float = 0.0,
        max_tokens: int = 8192,
    ) -> str:
        payload: dict[str, Any] = {
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "stream": False,
        }
        model = self._model_name()
        if model:
            payload["model"] = model

        with httpx.Client(timeout=300.0) as client:
            response = client.post(
                f"{self.base_url}/chat/completions",
                headers=self._headers(),
                json=payload,
            )
            response.raise_for_status()
            data = response.json()
        message = data["choices"][0]["message"]
        content = message.get("content") or ""
        if isinstance(content, list):
            content = "".join(
                part.get("text", "") if isinstance(part, dict) else str(part) for part in content
            )
        if not str(content).strip():
            # Some llama.cpp / Chandra GGUF builds put the answer into reasoning_content.
            content = message.get("reasoning_content") or ""
        return str(content)

    def ocr_image_to_html(self, image_path: Path) -> str:
        mime = mimetypes.guess_type(str(image_path))[0] or "image/jpeg"
        encoded = base64.b64encode(image_path.read_bytes()).decode("ascii")
        data_url = f"data:{mime};base64,{encoded}"
        messages = [
            {
                "role": "user",
                "content": [
                    {"type": "image_url", "image_url": {"url": data_url}},
                    {"type": "text", "text": OCR_PROMPT},
                ],
            }
        ]
        return self.chat(messages=messages)
