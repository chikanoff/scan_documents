"""Общий лимит одновременных запросов к Chandra на все документы и страницы."""

from __future__ import annotations

import time
import uuid

import redis

from app.core.config import get_settings

_KEY = "chandra:inflight"
_LEASE_SECONDS = 400
_WAIT_SECONDS = 3600

_ACQUIRE = """
local key = KEYS[1]
local limit = tonumber(ARGV[1])
local now = tonumber(ARGV[2])
local token = ARGV[3]
local lease = tonumber(ARGV[4])
redis.call('ZREMRANGEBYSCORE', key, '-inf', now)
if redis.call('ZCARD', key) < limit then
  redis.call('ZADD', key, now + lease, token)
  redis.call('EXPIRE', key, math.floor(lease) + 60)
  return 1
end
return 0
"""

_RELEASE = """
redis.call('ZREM', KEYS[1], ARGV[1])
return 1
"""


class ChandraSlot:
    def __init__(self, limit: int) -> None:
        self.limit = max(1, limit)
        self.token = str(uuid.uuid4())
        self._redis: redis.Redis | None = None
        self._held = False

    def __enter__(self) -> ChandraSlot:
        client = redis.Redis.from_url(get_settings().redis_url, decode_responses=True)
        self._redis = client
        deadline = time.monotonic() + _WAIT_SECONDS
        while True:
            now = time.time()
            got = client.eval(
                _ACQUIRE,
                1,
                _KEY,
                self.limit,
                now,
                self.token,
                _LEASE_SECONDS,
            )
            if int(got) == 1:
                self._held = True
                return self
            if time.monotonic() >= deadline:
                raise TimeoutError("Не дождались свободного слота Chandra")
            time.sleep(0.25)

    def __exit__(self, *exc: object) -> None:
        if self._held and self._redis is not None:
            self._redis.eval(_RELEASE, 1, _KEY, self.token)
            self._held = False
