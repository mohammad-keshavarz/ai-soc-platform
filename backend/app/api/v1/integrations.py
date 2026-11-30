"""Integration registry and health checks.

Integrations are configuration records plus a live reachability probe. No
credentials are stored in plaintext in the API response; only non-secret config
is returned. Installing or connecting an external product remains an explicit,
human-approved action.
"""
from __future__ import annotations

import time
import uuid

import httpx
from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.crud import extra_filters, page_of, paginate
from app.api.deps import record_audit, require
from app.core.exceptions import NotFoundError
from app.core.pagination import Page, PageParams, page_params
from app.core.permissions import Permission
from app.core.security import utcnow
from app.db.session import get_db
from app.models.automation import Integration
from app.models.identity import User
from app.schemas.automation import IntegrationCreate, IntegrationRead, IntegrationUpdate

router = APIRouter(prefix="/integrations", tags=["integrations"])


def _read(integration: Integration) -> IntegrationRead:
    data = IntegrationRead.model_validate(integration)
    # Never leak secret values that may have been stored in config.
    data.config = {k: ("***" if "secret" in k.lower() or "token" in k.lower() or "password" in k.lower() else v)
                   for k, v in (integration.config or {}).items()}
    return data


@router.get("", response_model=Page[IntegrationRead])
def list_integrations(
    params: PageParams = Depends(page_params),
    request: Request = None,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.INTEGRATION_VIEW)),
) -> Page[IntegrationRead]:
    rows, total = paginate(
        db, Integration, params,
        searchable=("name", "key", "kind", "description"),
        filters=extra_filters(request),
        default_sort="name",
    )
    return page_of([_read(i) for i in rows], total, params)


@router.get("/health")
def integrations_health(
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.INTEGRATION_VIEW)),
) -> dict:
    rows = db.scalars(select(Integration)).all()
    counts: dict[str, int] = {}
    for row in rows:
        counts[row.status] = counts.get(row.status, 0) + 1
    return {
        "total": len(rows),
        "by_status": counts,
        "enabled": sum(1 for r in rows if r.enabled),
        "items": [
            {
                "key": r.key,
                "name": r.name,
                "kind": r.kind,
                "status": r.status,
                "enabled": r.enabled,
                "latency_ms": r.latency_ms,
                "last_check_at": r.last_check_at.isoformat() if r.last_check_at else None,
                "last_error": r.last_error,
            }
            for r in rows
        ],
    }


@router.post("", response_model=IntegrationRead, status_code=201)
def create_integration(
    payload: IntegrationCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INTEGRATION_MANAGE)),
) -> IntegrationRead:
    integration = Integration(**payload.model_dump())
    db.add(integration)
    db.flush()
    record_audit(
        db, action="integration.create", user=actor, resource_type="integration",
        resource_id=integration.id, detail={"key": integration.key}, request=request,
    )
    db.commit()
    db.refresh(integration)
    return _read(integration)


@router.patch("/{integration_id}", response_model=IntegrationRead)
def update_integration(
    integration_id: uuid.UUID,
    payload: IntegrationUpdate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INTEGRATION_MANAGE)),
) -> IntegrationRead:
    integration = db.get(Integration, integration_id)
    if integration is None:
        raise NotFoundError("Integration not found.")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(integration, key, value)
    record_audit(
        db, action="integration.update", user=actor, resource_type="integration",
        resource_id=integration.id, request=request,
    )
    db.commit()
    db.refresh(integration)
    return _read(integration)


@router.post("/{integration_id}/check", response_model=IntegrationRead)
def check_integration(
    integration_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INTEGRATION_MANAGE)),
) -> IntegrationRead:
    integration = db.get(Integration, integration_id)
    if integration is None:
        raise NotFoundError("Integration not found.")

    integration.last_check_at = utcnow()
    if not integration.base_url:
        integration.status = "not_configured"
        integration.last_error = "No base URL configured."
        integration.latency_ms = None
    else:
        started = time.perf_counter()
        try:
            with httpx.Client(timeout=6.0, verify=True, follow_redirects=True) as client:
                response = client.get(integration.base_url)
            integration.latency_ms = int((time.perf_counter() - started) * 1000)
            if response.status_code < 500:
                integration.status = "healthy"
                integration.last_error = None
            else:
                integration.status = "degraded"
                integration.last_error = f"HTTP {response.status_code}"
        except httpx.HTTPError as exc:
            integration.status = "unreachable"
            integration.latency_ms = int((time.perf_counter() - started) * 1000)
            integration.last_error = type(exc).__name__

    record_audit(
        db, action="integration.check", user=actor, resource_type="integration",
        resource_id=integration.id,
        status="success" if integration.status == "healthy" else "failure",
        detail={"status": integration.status}, request=request,
    )
    db.commit()
    db.refresh(integration)
    return _read(integration)
