from __future__ import annotations

import base64
import json
import mimetypes
from pathlib import Path
from typing import Any

import httpx

from app.core.config import get_settings


class OpenRouterClient:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.base_url = self.settings.openrouter_base_url.rstrip("/")

    @property
    def enabled(self) -> bool:
        return bool(self.settings.openrouter_api_key.strip())

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self.settings.openrouter_api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "http://localhost",
            "X-Title": "scan-receipts",
        }

    def _complete(self, *, content: list[dict[str, Any]] | str) -> str:
        if not self.enabled:
            raise RuntimeError("Запасной сервис распознавания не настроен.")

        payload = {
            "model": self.settings.openrouter_model,
            "temperature": 0,
            "messages": [{"role": "user", "content": content}],
            "response_format": {"type": "json_object"},
            "reasoning": {"effort": "none"},
        }
        with httpx.Client(timeout=300.0) as client:
            response = client.post(
                f"{self.base_url}/chat/completions",
                headers=self._headers(),
                json=payload,
            )
            response.raise_for_status()
            data = response.json()
        return data["choices"][0]["message"]["content"]

    def html_to_json(self, *, html: str, prompt: str, schema_hint: dict[str, Any]) -> str:
        text = (
            f"{prompt}\n\n"
            "Верни только JSON-объект по схеме.\n"
            f"Schema:\n{json.dumps(schema_hint, ensure_ascii=False)}\n\n"
            f"HTML:\n{html}"
        )
        return self._complete(content=text)

    def images_to_json(
        self,
        *,
        image_paths: list[Path],
        prompt: str,
        schema_hint: dict[str, Any],
    ) -> str:
        content: list[dict[str, Any]] = [
            {
                "type": "text",
                "text": (
                    f"{prompt}\n\n"
                    "Верни только JSON-объект по схеме.\n"
                    f"Schema:\n{json.dumps(schema_hint, ensure_ascii=False)}"
                ),
            }
        ]
        for path in image_paths:
            mime = mimetypes.guess_type(str(path))[0] or "image/jpeg"
            encoded = base64.b64encode(path.read_bytes()).decode("ascii")
            content.append(
                {
                    "type": "image_url",
                    "image_url": {"url": f"data:{mime};base64,{encoded}"},
                }
            )
        return self._complete(content=content)
