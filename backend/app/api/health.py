from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.deps import get_session
from app.ocr.chandra import ChandraClient
from app.schemas.documents import HealthOut

router = APIRouter()


@router.get("/health", response_model=HealthOut)
def health(db: Session = Depends(get_session)) -> HealthOut:
    try:
        db.execute(text("SELECT 1"))
        database = "ok"
    except Exception as exc:  # noqa: BLE001
        database = f"error:{exc.__class__.__name__}"

    chandra = ChandraClient().health()
    status = "ok" if database == "ok" else "degraded"
    return HealthOut(status=status, chandra=chandra, database=database)
