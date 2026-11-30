"""Authentication endpoints: login, refresh, logout, profile."""
from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, record_audit
from app.api.serializers import user_read
from app.core.config import settings
from app.core.exceptions import AuthenticationError, ConflictError
from app.core.security import (
    JWTError,
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    token_fingerprint,
    utcnow,
    verify_password,
)
from app.db.session import get_db
from app.models.identity import RefreshToken, User
from app.schemas.common import Message
from app.schemas.identity import (
    ChangePasswordRequest,
    LoginRequest,
    PreferencesUpdate,
    RefreshRequest,
    TokenPair,
    UserRead,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _issue_tokens(db: Session, user: User, request: Request) -> TokenPair:
    access = create_access_token(str(user.id), email=user.email)
    refresh = create_refresh_token(str(user.id))
    db.add(
        RefreshToken(
            user_id=user.id,
            fingerprint=token_fingerprint(refresh),
            expires_at=datetime.now(UTC).replace(microsecond=0)
            + timedelta(days=settings.refresh_token_ttl_days),
            created_at=utcnow(),
            user_agent=(request.headers.get("user-agent") or "")[:250] or None,
            ip_address=request.client.host if request.client else None,
        )
    )
    return TokenPair(
        access_token=access,
        refresh_token=refresh,
        expires_in=settings.access_token_ttl_minutes * 60,
    )


@router.post("/login", response_model=TokenPair)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)) -> TokenPair:
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if user is None or not verify_password(payload.password, user.hashed_password):
        record_audit(
            db,
            action="auth.login",
            status="failure",
            actor_email=payload.email,
            detail={"reason": "invalid_credentials"},
            request=request,
        )
        db.commit()
        raise AuthenticationError("Invalid email or password.")
    if not user.is_active:
        record_audit(
            db,
            action="auth.login",
            status="failure",
            actor_email=payload.email,
            detail={"reason": "inactive_account"},
            request=request,
        )
        db.commit()
        raise AuthenticationError("This account is disabled.")

    user.last_login_at = utcnow()
    tokens = _issue_tokens(db, user, request)
    record_audit(
        db,
        action="auth.login",
        user=user,
        resource_type="user",
        resource_id=user.id,
        request=request,
    )
    db.commit()
    return tokens


@router.post("/refresh", response_model=TokenPair)
def refresh(payload: RefreshRequest, request: Request, db: Session = Depends(get_db)) -> TokenPair:
    try:
        claims = decode_token(payload.refresh_token)
    except JWTError as exc:
        raise AuthenticationError("Invalid refresh token.") from exc
    if claims.get("type") != "refresh":
        raise AuthenticationError("Wrong token type.")

    stored = db.scalar(
        select(RefreshToken).where(RefreshToken.fingerprint == token_fingerprint(payload.refresh_token))
    )
    if stored is None or stored.revoked:
        raise AuthenticationError("Refresh token has been revoked.")

    user = db.get(User, stored.user_id)
    if user is None or not user.is_active:
        raise AuthenticationError("Account is not available.")

    stored.revoked = True
    tokens = _issue_tokens(db, user, request)
    db.commit()
    return tokens


@router.post("/logout", response_model=Message)
def logout(
    payload: RefreshRequest | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    request: Request = None,
) -> Message:
    if payload is not None:
        stored = db.scalar(
            select(RefreshToken).where(
                RefreshToken.fingerprint == token_fingerprint(payload.refresh_token)
            )
        )
        if stored:
            stored.revoked = True
    record_audit(db, action="auth.logout", user=user, request=request)
    db.commit()
    return Message(message="Signed out.")


@router.get("/me", response_model=UserRead)
def me(user: User = Depends(get_current_user)) -> UserRead:
    return user_read(user)


@router.patch("/me/preferences", response_model=UserRead)
def update_preferences(
    payload: PreferencesUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> UserRead:
    if payload.locale is not None:
        user.locale = payload.locale
    if payload.theme is not None:
        user.theme = payload.theme
    db.commit()
    db.refresh(user)
    return user_read(user)


@router.post("/me/password", response_model=Message)
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Message:
    if not verify_password(payload.current_password, user.hashed_password):
        raise AuthenticationError("Current password is incorrect.")
    if verify_password(payload.new_password, user.hashed_password):
        raise ConflictError("The new password must differ from the current one.")
    user.hashed_password = hash_password(payload.new_password)
    record_audit(db, action="auth.password_change", user=user, request=request)
    db.commit()
    return Message(message="Password updated.")
