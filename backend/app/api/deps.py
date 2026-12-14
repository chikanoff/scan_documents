"""Auth dependency placeholder — will host get_current_user later."""

from collections.abc import Generator

from sqlalchemy.orm import Session

from app.core.db import get_db


def get_session() -> Generator[Session, None, None]:
    yield from get_db()


def get_current_user() -> None:
    """Заглушка под будущую авторизацию."""
    return None
