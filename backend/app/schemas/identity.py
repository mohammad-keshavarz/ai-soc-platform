"""Identity schemas: users, roles, organizations, audit, auth."""
from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import EmailAddress, ORMModel


# --------------------------------------------------------------------------
# Auth
# --------------------------------------------------------------------------
class LoginRequest(BaseModel):
    email: EmailAddress
    password: str = Field(min_length=1, max_length=200)


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class RefreshRequest(BaseModel):
    refresh_token: str


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=10, max_length=200)


class PreferencesUpdate(BaseModel):
    locale: str | None = Field(default=None, pattern="^(en|fa)$")
    theme: str | None = Field(default=None, pattern="^(light|dark)$")


# --------------------------------------------------------------------------
# Organization
# --------------------------------------------------------------------------
class OrganizationCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    slug: str = Field(min_length=2, max_length=80, pattern=r"^[a-z0-9-]+$")
    description: str | None = None


class OrganizationUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    description: str | None = None
    is_active: bool | None = None


class OrganizationRead(ORMModel):
    id: uuid.UUID
    name: str
    slug: str
    description: str | None
    is_active: bool
    created_at: datetime


# --------------------------------------------------------------------------
# Role / permission
# --------------------------------------------------------------------------
class RoleCreate(BaseModel):
    name: str = Field(min_length=2, max_length=60, pattern=r"^[a-z0-9_]+$")
    description: str = ""
    permissions: list[str] = Field(default_factory=list)


class RoleUpdate(BaseModel):
    description: str | None = None
    permissions: list[str] | None = None


class RoleRead(ORMModel):
    id: uuid.UUID
    name: str
    description: str
    is_system: bool
    permissions: list[str] = Field(default_factory=list)

    @field_validator("permissions", mode="before")
    @classmethod
    def _codes(cls, value):
        if value and hasattr(value[0], "code"):
            return [p.code for p in value]
        return value


class PermissionRead(ORMModel):
    id: uuid.UUID
    code: str
    description: str


# --------------------------------------------------------------------------
# User
# --------------------------------------------------------------------------
class UserCreate(BaseModel):
    email: EmailAddress
    full_name: str = Field(min_length=2, max_length=160)
    password: str = Field(min_length=10, max_length=200)
    roles: list[str] = Field(default_factory=lambda: ["viewer"])
    organization_id: uuid.UUID | None = None
    is_active: bool = True


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    is_active: bool | None = None
    roles: list[str] | None = None
    organization_id: uuid.UUID | None = None
    password: str | None = Field(default=None, min_length=10, max_length=200)


class UserRead(ORMModel):
    id: uuid.UUID
    email: EmailAddress
    full_name: str
    is_active: bool
    is_superuser: bool
    locale: str
    theme: str
    last_login_at: datetime | None
    organization_id: uuid.UUID | None
    created_at: datetime
    roles: list[str] = Field(default_factory=list)
    permissions: list[str] = Field(default_factory=list)

    @field_validator("roles", mode="before")
    @classmethod
    def _role_names(cls, value):
        if value and hasattr(value[0], "name"):
            return [r.name for r in value]
        return value


class UserSummary(ORMModel):
    id: uuid.UUID
    email: EmailAddress
    full_name: str


class MeRead(UserRead):
    pass


# --------------------------------------------------------------------------
# Audit
# --------------------------------------------------------------------------
class AuditRead(ORMModel):
    id: uuid.UUID
    created_at: datetime
    actor_id: uuid.UUID | None
    actor_email: str | None
    action: str
    resource_type: str
    resource_id: str | None
    status: str
    ip_address: str | None
    user_agent: str | None
    detail: dict


class ApiTokenCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    scopes: list[str] = Field(default_factory=list)


class ApiTokenCreated(BaseModel):
    id: uuid.UUID
    name: str
    token: str
    prefix: str
    scopes: list[str]


class ApiTokenRead(ORMModel):
    id: uuid.UUID
    name: str
    prefix: str
    scopes: list[str]
    is_active: bool
    last_used_at: datetime | None
    created_at: datetime
