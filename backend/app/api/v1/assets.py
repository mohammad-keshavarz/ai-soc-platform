"""Asset inventory, history, authorized discovery and isolation requests."""
from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.crud import extra_filters, page_of, paginate
from app.api.deps import record_audit, require
from app.core.exceptions import NotFoundError, ValidationError
from app.core.pagination import Page, PageParams, page_params
from app.core.permissions import Permission
from app.core.security import utcnow
from app.db.session import get_db
from app.models.identity import User
from app.models.soc import Asset, AssetHistory
from app.schemas.common import Message
from app.schemas.soc import AssetCreate, AssetHistoryRead, AssetRead, AssetUpdate
from app.services import approvals

router = APIRouter(prefix="/assets", tags=["assets"])


def _read(asset: Asset) -> AssetRead:
    data = AssetRead.model_validate(asset)
    data.vulnerability_count = len(asset.vulnerabilities)
    return data


@router.get("", response_model=Page[AssetRead])
def list_assets(
    params: PageParams = Depends(page_params),
    request: Request = None,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.ASSET_VIEW)),
) -> Page[AssetRead]:
    rows, total = paginate(
        db, Asset, params,
        searchable=("name", "hostname", "ip_address", "owner", "os"),
        filters=extra_filters(request),
        default_sort="created_at",
    )
    return page_of([_read(a) for a in rows], total, params)


@router.post("", response_model=AssetRead, status_code=201)
def create_asset(
    payload: AssetCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.ASSET_MANAGE)),
) -> AssetRead:
    asset = Asset(**payload.model_dump(), last_seen_at=utcnow())
    db.add(asset)
    db.flush()
    db.add(
        AssetHistory(
            asset_id=asset.id,
            created_at=utcnow(),
            change_type="created",
            summary=f"Asset '{asset.name}' added to inventory",
            detail={"source": "manual"},
            actor=actor.full_name,
        )
    )
    record_audit(
        db, action="asset.create", user=actor, resource_type="asset",
        resource_id=asset.id, detail={"name": asset.name}, request=request,
    )
    db.commit()
    db.refresh(asset)
    return _read(asset)


@router.get("/{asset_id}", response_model=AssetRead)
def get_asset(
    asset_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.ASSET_VIEW)),
) -> AssetRead:
    asset = db.get(Asset, asset_id)
    if asset is None:
        raise NotFoundError("Asset not found.")
    return _read(asset)


@router.patch("/{asset_id}", response_model=AssetRead)
def update_asset(
    asset_id: uuid.UUID,
    payload: AssetUpdate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.ASSET_MANAGE)),
) -> AssetRead:
    asset = db.get(Asset, asset_id)
    if asset is None:
        raise NotFoundError("Asset not found.")
    changed = []
    for key, value in payload.model_dump(exclude_unset=True).items():
        if getattr(asset, key) != value:
            setattr(asset, key, value)
            changed.append(key)
    if changed:
        db.add(
            AssetHistory(
                asset_id=asset.id,
                created_at=utcnow(),
                change_type="updated",
                summary=f"Updated fields: {', '.join(changed)}",
                detail={"fields": changed},
                actor=actor.full_name,
            )
        )
    record_audit(
        db, action="asset.update", user=actor, resource_type="asset",
        resource_id=asset.id, detail={"fields": changed}, request=request,
    )
    db.commit()
    db.refresh(asset)
    return _read(asset)


@router.delete("/{asset_id}", response_model=Message)
def delete_asset(
    asset_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.ASSET_MANAGE)),
) -> Message:
    asset = db.get(Asset, asset_id)
    if asset is None:
        raise NotFoundError("Asset not found.")
    name = asset.name
    db.delete(asset)
    record_audit(
        db, action="asset.delete", user=actor, resource_type="asset",
        resource_id=asset_id, detail={"name": name}, request=request,
    )
    db.commit()
    return Message(message=f"Asset '{name}' removed from inventory.")


@router.get("/{asset_id}/history", response_model=list[AssetHistoryRead])
def asset_history(
    asset_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.ASSET_VIEW)),
) -> list[AssetHistoryRead]:
    asset = db.get(Asset, asset_id)
    if asset is None:
        raise NotFoundError("Asset not found.")
    entries = sorted(asset.history, key=lambda h: h.created_at, reverse=True)
    return [AssetHistoryRead.model_validate(h) for h in entries]


@router.post("/{asset_id}/isolate", status_code=202)
def request_isolation(
    asset_id: uuid.UUID,
    request: Request,
    reason: str | None = None,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INCIDENT_RESPOND)),
) -> dict:
    """Isolation is disruptive, so it is always routed through approval."""
    asset = db.get(Asset, asset_id)
    if asset is None:
        raise NotFoundError("Asset not found.")
    approval = approvals.create_request(
        db,
        action="asset.isolate",
        title=f"Isolate asset '{asset.name}'",
        user=actor,
        resource_type="asset",
        resource_id=str(asset.id),
        reason=reason or "Requested from asset detail view.",
        payload={"asset_id": str(asset.id)},
        risk_level="high",
    )
    record_audit(
        db, action="asset.isolate.request", user=actor, resource_type="asset",
        resource_id=asset.id, detail={"approval_id": str(approval.id)}, request=request,
    )
    db.commit()
    return {
        "status": "approval_required",
        "approval_id": str(approval.id),
        "message": "Isolation requires human approval before it is executed.",
    }


# --------------------------------------------------------------------------
# Authorized discovery
# --------------------------------------------------------------------------
class DiscoveryRequest(BaseModel):
    method: str = Field(default="manual_import", pattern="^(manual_import|nmap)$")
    scope: str | None = None
    hosts: list[dict] = Field(default_factory=list)
    note: str | None = None


@router.post("/discovery/run", status_code=202)
def discover(
    payload: DiscoveryRequest,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.ASSET_DISCOVER)),
) -> dict:
    """Import discovered hosts, or request approval for an active scan.

    Active network scanning is never started implicitly: it is returned as an
    approval request with the scope recorded so a human can authorize it.
    """
    if payload.method == "nmap":
        if not payload.scope:
            raise ValidationError("An explicit scope is required for active scanning.")
        approval = approvals.create_request(
            db,
            action="scan.external",
            title=f"Authorized discovery scan of {payload.scope}",
            user=actor,
            resource_type="scan",
            reason=payload.note or "Active discovery requires explicit authorization.",
            payload={"scope": payload.scope, "tool": "nmap"},
            risk_level="high",
        )
        record_audit(
            db, action="asset.discover.request", user=actor, resource_type="scan",
            detail={"scope": payload.scope}, request=request,
        )
        db.commit()
        return {
            "status": "approval_required",
            "approval_id": str(approval.id),
            "message": "Active scanning is high-impact and requires approval.",
        }

    if not payload.hosts:
        raise ValidationError("Provide at least one host to import.")

    created = 0
    updated = 0
    for host in payload.hosts:
        name = host.get("name") or host.get("hostname") or host.get("ip_address")
        if not name:
            continue
        existing = None
        if host.get("ip_address"):
            existing = db.scalar(select(Asset).where(Asset.ip_address == host["ip_address"]))
        if existing:
            existing.last_seen_at = utcnow()
            updated += 1
            continue
        asset = Asset(
            name=name,
            hostname=host.get("hostname"),
            ip_address=host.get("ip_address"),
            mac_address=host.get("mac_address"),
            asset_type=host.get("asset_type", "server"),
            os=host.get("os"),
            criticality=host.get("criticality", "medium"),
            owner=host.get("owner"),
            tags=host.get("tags", []),
            services=host.get("services", []),
            last_seen_at=utcnow(),
        )
        db.add(asset)
        db.flush()
        db.add(
            AssetHistory(
                asset_id=asset.id,
                created_at=utcnow(),
                change_type="discovered",
                summary="Asset imported by authorized discovery",
                detail={"method": payload.method},
                actor=actor.full_name,
            )
        )
        created += 1

    record_audit(
        db, action="asset.discover.import", user=actor, resource_type="asset",
        detail={"created": created, "updated": updated}, request=request,
    )
    db.commit()
    return {"status": "completed", "created": created, "updated": updated}
