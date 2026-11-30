"""Roles, permissions and organizations."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.crud import page_of, paginate
from app.api.deps import record_audit, require
from app.core.exceptions import ConflictError, NotFoundError, ValidationError
from app.core.pagination import Page, PageParams, page_params
from app.core.permissions import ALL_PERMISSIONS, Permission
from app.db.session import get_db
from app.models.identity import Organization, Permission as PermissionModel, Role, User
from app.schemas.common import Message
from app.schemas.identity import (
    OrganizationCreate,
    OrganizationRead,
    OrganizationUpdate,
    PermissionRead,
    RoleCreate,
    RoleRead,
    RoleUpdate,
)

router = APIRouter(tags=["access-control"])


# --------------------------------------------------------------------------
# Roles
# --------------------------------------------------------------------------
@router.get("/roles", response_model=list[RoleRead])
def list_roles(
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.ROLE_VIEW)),
) -> list[RoleRead]:
    roles = db.scalars(select(Role).order_by(Role.name)).all()
    return [RoleRead.model_validate(r) for r in roles]


@router.post("/roles", response_model=RoleRead, status_code=201)
def create_role(
    payload: RoleCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.ROLE_MANAGE)),
) -> RoleRead:
    if db.scalar(select(Role).where(Role.name == payload.name)):
        raise ConflictError("A role with this name already exists.")
    unknown = set(payload.permissions) - set(ALL_PERMISSIONS)
    if unknown:
        raise ValidationError(f"Unknown permissions: {', '.join(sorted(unknown))}")

    perms = db.scalars(
        select(PermissionModel).where(PermissionModel.code.in_(payload.permissions))
    ).all()
    role = Role(name=payload.name, description=payload.description, permissions=list(perms))
    db.add(role)
    db.flush()
    record_audit(db, action="role.create", user=actor, resource_type="role", resource_id=role.id, request=request)
    db.commit()
    db.refresh(role)
    return RoleRead.model_validate(role)


@router.patch("/roles/{role_id}", response_model=RoleRead)
def update_role(
    role_id: uuid.UUID,
    payload: RoleUpdate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.ROLE_MANAGE)),
) -> RoleRead:
    role = db.get(Role, role_id)
    if role is None:
        raise NotFoundError("Role not found.")
    if role.name == "admin":
        raise ConflictError("The admin role cannot be modified.")
    if payload.description is not None:
        role.description = payload.description
    if payload.permissions is not None:
        unknown = set(payload.permissions) - set(ALL_PERMISSIONS)
        if unknown:
            raise ValidationError(f"Unknown permissions: {', '.join(sorted(unknown))}")
        role.permissions = list(
            db.scalars(select(PermissionModel).where(PermissionModel.code.in_(payload.permissions))).all()
        )
    record_audit(db, action="role.update", user=actor, resource_type="role", resource_id=role.id, request=request)
    db.commit()
    db.refresh(role)
    return RoleRead.model_validate(role)


@router.delete("/roles/{role_id}", response_model=Message)
def delete_role(
    role_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.ROLE_MANAGE)),
) -> Message:
    role = db.get(Role, role_id)
    if role is None:
        raise NotFoundError("Role not found.")
    if role.is_system:
        raise ConflictError("System roles cannot be deleted.")
    if role.users:
        raise ConflictError("Detach this role from all users before deleting it.")
    db.delete(role)
    record_audit(db, action="role.delete", user=actor, resource_type="role", resource_id=role_id, request=request)
    db.commit()
    return Message(message="Role deleted.")


@router.get("/permissions", response_model=list[PermissionRead])
def list_permissions(
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.ROLE_VIEW)),
) -> list[PermissionRead]:
    perms = db.scalars(select(PermissionModel).order_by(PermissionModel.code)).all()
    return [PermissionRead.model_validate(p) for p in perms]


# --------------------------------------------------------------------------
# Organizations
# --------------------------------------------------------------------------
@router.get("/organizations", response_model=Page[OrganizationRead])
def list_organizations(
    params: PageParams = Depends(page_params),
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.ORG_VIEW)),
) -> Page[OrganizationRead]:
    rows, total = paginate(db, Organization, params, searchable=("name", "slug"), default_sort="name")
    return page_of([OrganizationRead.model_validate(o) for o in rows], total, params)


@router.post("/organizations", response_model=OrganizationRead, status_code=201)
def create_organization(
    payload: OrganizationCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.ORG_MANAGE)),
) -> OrganizationRead:
    if db.scalar(select(Organization).where(Organization.slug == payload.slug)):
        raise ConflictError("An organization with this slug already exists.")
    org = Organization(**payload.model_dump())
    db.add(org)
    db.flush()
    record_audit(db, action="org.create", user=actor, resource_type="organization", resource_id=org.id, request=request)
    db.commit()
    db.refresh(org)
    return OrganizationRead.model_validate(org)


@router.patch("/organizations/{org_id}", response_model=OrganizationRead)
def update_organization(
    org_id: uuid.UUID,
    payload: OrganizationUpdate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.ORG_MANAGE)),
) -> OrganizationRead:
    org = db.get(Organization, org_id)
    if org is None:
        raise NotFoundError("Organization not found.")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(org, key, value)
    record_audit(db, action="org.update", user=actor, resource_type="organization", resource_id=org.id, request=request)
    db.commit()
    db.refresh(org)
    return OrganizationRead.model_validate(org)
