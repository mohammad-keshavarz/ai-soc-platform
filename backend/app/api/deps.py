"""Shared FastAPI dependencies: authentication, RBAC, audit helpers."""
from __future__ import annotations

import uuid
from collections.abc import Callable
from datetime import datetime

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import AuthenticationError, PermissionDeniedError
from app.core.permissions import Permission
from app.core.security import JWTError, decode_token, token_fingerprint, utcnow
from app.db.session import get_db
from app.models.identity import ApiToken, AuditLog, User

bearer_scheme = HTTPBearer(auto_error=False, description="JWT access token")


def _load_user_from_token(db: Session, token: str) -> User:
    try:
        payload = decode_token(token)
    except JWTError as exc:  # expired / malformed
        raise AuthenticationError("Invalid or expired token.") from exc

    if payload.get("type") != "access":
        raise AuthenticationError("Wrong token type.")

    subject = payload.get("sub")
    try:
        user_id = uuid.UUID(str(subject))
    except (ValueError, TypeError) as exc:
        raise AuthenticationError("Malformed token subject.") from exc

    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise AuthenticationError("Account is inactive or does not exist.")
    return user


def _load_user_from_api_token(db: Session, token: str) -> User | None:
    record = db.scalar(
        select(ApiToken).where(
            ApiToken.token_hash == token_fingerprint(token),
            ApiToken.is_active.is_(True),
        )
    )
    if record is None:
        return None
    if record.user_id is None:
        return None
    user = db.get(User, record.user_id)
    if user is None or not user.is_active:
        return None
    record.last_used_at = utcnow()
    db.commit()
    return user


def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    token = credentials.credentials if credentials else None
    if not token:
        header = request.headers.get("x-api-key")
        if header:
            user = _load_user_from_api_token(db, header)
            if user:
                return user
        raise AuthenticationError("Authentication required.")

    if token.startswith("soc_"):
        user = _load_user_from_api_token(db, token)
        if user:
            return user
        raise AuthenticationError("Invalid API token.")

    return _load_user_from_token(db, token)


def get_optional_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    try:
        return get_current_user(request, credentials, db)
    except AuthenticationError:
        return None


def require(*permissions: Permission | str) -> Callable[..., User]:
    """Dependency factory enforcing that the caller holds every listed permission."""
    required = {p.value if isinstance(p, Permission) else p for p in permissions}

    def _checker(user: User = Depends(get_current_user)) -> User:
        if not required.issubset(user.permission_codes):
            missing = sorted(required - user.permission_codes)
            raise PermissionDeniedError(
                "You do not have permission to perform this action.",
                detail={"missing_permissions": missing},
            )
        return user

    return _checker


def require_any(*permissions: Permission | str) -> Callable[..., User]:
    allowed = {p.value if isinstance(p, Permission) else p for p in permissions}

    def _checker(user: User = Depends(get_current_user)) -> User:
        if not (user.permission_codes & allowed):
            raise PermissionDeniedError(
                "You do not have permission to perform this action.",
                detail={"required_any": sorted(allowed)},
            )
        return user

    return _checker


# --------------------------------------------------------------------------
# Audit
# --------------------------------------------------------------------------
def record_audit(
    db: Session,
    *,
    action: str,
    user: User | None = None,
    resource_type: str = "",
    resource_id: str | uuid.UUID | None = None,
    status: str = "success",
    detail: dict | None = None,
    request: Request | None = None,
    actor_email: str | None = None,
) -> AuditLog:
    entry = AuditLog(
        created_at=utcnow(),
        actor_id=user.id if user else None,
        actor_email=user.email if user else actor_email,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id is not None else None,
        status=status,
        ip_address=request.client.host if request and request.client else None,
        user_agent=(request.headers.get("user-agent")[:250] if request and request.headers.get("user-agent") else None),
        detail=detail or {},
    )
    db.add(entry)
    db.flush()
    return entry


def client_meta(request: Request) -> dict:
    return {
        "ip": request.client.host if request.client else None,
        "user_agent": request.headers.get("user-agent"),
    }


def parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    return datetime.fromisoformat(value.replace("Z", "+00:00"))
