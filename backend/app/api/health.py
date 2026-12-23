import time

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.deps import get_session
from app.ocr.chandra import ChandraClient
from app.schemas.documents import HealthOut

router = APIRouter()

# Chandra опрашивается по HTTP, поэтому кэшируем результат на короткое время.
_CHANDRA_HEALTH_TTL = 15.0
_chandra_health_cache: tuple[float, str] | None = None


def _chandra_health() -> str:
    global _chandra_health_cache
    now = time.monotonic()
    if _chandra_health_cache is not None:
        cached_at, value = _chandra_health_cache
        if now - cached_at < _CHANDRA_HEALTH_TTL:
            return value
    value = ChandraClient().health()
    _chandra_health_cache = (now, value)
    return value


@router.get("/health", response_model=HealthOut)
def health(db: Session = Depends(get_session)) -> HealthOut:
    try:
        db.execute(text("SELECT 1"))
        database = "ok"
    except Exception as exc:  # noqa: BLE001
        database = f"error:{exc.__class__.__name__}"

    chandra = _chandra_health()
    status = "ok" if database == "ok" else "degraded"
    return HealthOut(status=status, chandra=chandra, database=database)
