from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_session, require_admin
from app.models.user import User
from app.schemas.auth import UserCreate, UserOut, UserPatch
from app.services import users as users_service

router = APIRouter()


@router.get("", response_model=list[UserOut])
def list_users(
    db: Session = Depends(get_session),
    _admin: User = Depends(require_admin),
) -> list[User]:
    return users_service.list_users(db)


@router.post("", response_model=UserOut, status_code=201)
def create_user(
    body: UserCreate,
    db: Session = Depends(get_session),
    _admin: User = Depends(require_admin),
) -> User:
    return users_service.create_user(db, body.username, body.password, body.role)


@router.patch("/{user_id}", response_model=UserOut)
def update_user(
    user_id: UUID,
    body: UserPatch,
    db: Session = Depends(get_session),
    admin: User = Depends(require_admin),
) -> User:
    return users_service.update_user(
        db,
        admin,
        user_id,
        is_active=body.is_active,
        password=body.password,
    )
