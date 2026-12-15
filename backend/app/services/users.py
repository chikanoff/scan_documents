from __future__ import annotations

import logging
import re
import uuid

from fastapi import HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password, verify_password
from app.models.document import Document
from app.models.user import User, UserRole

logger = logging.getLogger(__name__)

_USERNAME = re.compile(r"^[A-Za-z0-9_.-]+$")


def _check_username(username: str) -> str:
    cleaned = username.strip()
    if not _USERNAME.fullmatch(cleaned):
        raise HTTPException(
            status_code=400,
            detail="Логин: латиница, цифры и символы _ . -",
        )
    return cleaned


def authenticate(db: Session, username: str, password: str) -> User:
    user = db.scalar(select(User).where(User.username == username.strip()))
    if user is None or not verify_password(password, user.password_hash):
        raise HTTPException(status_code=401, detail="Неверный логин или пароль")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Учётная запись отключена")
    return user


def list_users(db: Session) -> list[User]:
    return list(db.scalars(select(User).order_by(User.created_at.asc())).all())


def create_user(db: Session, username: str, password: str, role: UserRole) -> User:
    cleaned = _check_username(username)
    exists = db.scalar(select(User.id).where(User.username == cleaned))
    if exists is not None:
        raise HTTPException(status_code=409, detail="Такой логин уже есть")
    user = User(
        id=uuid.uuid4(),
        username=cleaned,
        password_hash=hash_password(password),
        role=role,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def update_user(
    db: Session,
    actor: User,
    user_id: uuid.UUID,
    *,
    is_active: bool | None,
    password: str | None,
) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Пользователь не найден")
    if user.id == actor.id and is_active is False:
        raise HTTPException(status_code=400, detail="Нельзя отключить свою учётную запись")
    if is_active is not None:
        user.is_active = is_active
    if password:
        user.password_hash = hash_password(password)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def ensure_admin_and_owners() -> None:
    from app.core.db import SessionLocal

    settings = get_settings()
    db = SessionLocal()
    try:
        username = settings.admin_username.strip() or "admin"
        admin = db.scalar(select(User).where(User.username == username))
        if admin is None and settings.admin_password:
            admin = User(
                id=uuid.uuid4(),
                username=username,
                password_hash=hash_password(settings.admin_password),
                role=UserRole.admin,
                is_active=True,
            )
            db.add(admin)
            db.commit()
            db.refresh(admin)
            logger.info("Создан администратор %s", username)
        elif admin is None:
            logger.warning("Нет пользователей и не задан ADMIN_PASSWORD — войти нельзя")
            return

        db.execute(
            update(Document).where(Document.owner_id.is_(None)).values(owner_id=admin.id)
        )
        db.commit()
    finally:
        db.close()
