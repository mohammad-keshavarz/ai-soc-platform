"""User management."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.crud import extra_filters, page_of, paginate
from app.api.deps import record_audit, require
from app.api.serializers import user_read
from app.core.exceptions import ConflictError, NotFoundError
from app.core.pagination import Page, PageParams, page_params
from app.core.permissions import Permission
from app.core.security import hash_password
from app.db.session import get_db
from app.models.identity import Role, User
from app.schemas.common import Message
from app.schemas.identity import UserCreate, UserRead, UserUpdate

router = APIRouter(prefix="/users", tags=["users"])


def _resolve_roles(db: Session, names: list[str]) -> list[Role]:
    roles = list(db.scalars(select(Role).where(Role.name.in_(names))).all())
    missing = set(names) - {r.name for r in roles}
    if missing:
        raise NotFoundError(f"Unknown role(s): {', '.join(sorted(missing))}")
    return roles


@router.get("", response_model=Page[UserRead])
def list_users(
    params: PageParams = Depends(page_params),
    request: Request = None,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.USER_VIEW)),
) -> Page[UserRead]:
    rows, total = paginate(
        db, User, params, searchable=("email", "full_name"), filters=extra_filters(request)
    )
    return page_of([user_read(u) for u in rows], total, params)


@router.post("", response_model=UserRead, status_code=201)
def create_user(
    payload: UserCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.USER_MANAGE)),
) -> UserRead:
    email = payload.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise ConflictError("A user with this email already exists.")
    user = User(
        email=email,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        is_active=payload.is_active,
        organization_id=payload.organization_id,
        roles=_resolve_roles(db, payload.roles),
    )
    db.add(user)
    db.flush()
    record_audit(
        db, action="user.create", user=actor, resource_type="user",
        resource_id=user.id, detail={"email": email, "roles": payload.roles}, request=request,
    )
    db.commit()
    db.refresh(user)
    return user_read(user)


@router.get("/{user_id}", response_model=UserRead)
def get_user(
    user_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.USER_VIEW)),
) -> UserRead:
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found.")
    return user_read(user)


@router.patch("/{user_id}", response_model=UserRead)
def update_user(
    user_id: uuid.UUID,
    payload: UserUpdate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.USER_MANAGE)),
) -> UserRead:
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found.")

    data = payload.model_dump(exclude_unset=True)
    if "full_name" in data:
        user.full_name = data["full_name"]
    if "is_active" in data:
        user.is_active = data["is_active"]
    if "organization_id" in data:
        user.organization_id = data["organization_id"]
    if data.get("password"):
        user.hashed_password = hash_password(data["password"])
    if data.get("roles") is not None:
        user.roles = _resolve_roles(db, data["roles"])

    record_audit(
        db, action="user.update", user=actor, resource_type="user",
        resource_id=user.id, detail={"fields": sorted(data.keys())}, request=request,
    )
    db.commit()
    db.refresh(user)
    return user_read(user)


@router.delete("/{user_id}", response_model=Message)
def deactivate_user(
    user_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.USER_MANAGE)),
) -> Message:
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found.")
    if user.id == actor.id:
        raise ConflictError("You cannot deactivate your own account.")
    user.is_active = False
    record_audit(
        db, action="user.deactivate", user=actor, resource_type="user",
        resource_id=user.id, request=request,
    )
    db.commit()
    return Message(message="User deactivated.")
