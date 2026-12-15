from __future__ import annotations

import secrets
from uuid import UUID

import redis

from app.core.config import get_settings

COOKIE_NAME = "session"


def _client() -> redis.Redis:
    return redis.Redis.from_url(get_settings().redis_url, decode_responses=True)


def create_session(user_id: UUID) -> str:
    settings = get_settings()
    token = secrets.token_urlsafe(32)
    _client().setex(f"session:{token}", settings.session_ttl_seconds, str(user_id))
    return token


def read_session(token: str) -> UUID | None:
    value = _client().get(f"session:{token}")
    if not value:
        return None
    try:
        return UUID(value)
    except ValueError:
        return None


def delete_session(token: str) -> None:
    _client().delete(f"session:{token}")
