"""Serialization helpers that need computed fields."""
from __future__ import annotations

from app.models.identity import User
from app.schemas.identity import UserRead


def user_read(user: User) -> UserRead:
    data = UserRead.model_validate(user)
    data.permissions = sorted(user.permission_codes)
    return data
