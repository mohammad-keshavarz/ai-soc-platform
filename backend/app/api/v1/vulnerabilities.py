"""Vulnerability management."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.crud import extra_filters, page_of, paginate
from app.api.deps import record_audit, require
from app.core.exceptions import NotFoundError
from app.core.pagination import Page, PageParams, page_params
from app.core.permissions import Permission
from app.core.security import utcnow
from app.db.session import get_db
from app.models.identity import User
from app.models.soc import Asset, Vulnerability
from app.schemas.common import Message
from app.schemas.soc import VulnerabilityCreate, VulnerabilityRead, VulnerabilityUpdate

router = APIRouter(prefix="/vulnerabilities", tags=["vulnerabilities"])


def _read(v: Vulnerability) -> VulnerabilityRead:
    data = VulnerabilityRead.model_validate(v)
    data.affected_assets = len(v.assets)
    return data


@router.get("", response_model=Page[VulnerabilityRead])
def list_vulnerabilities(
    params: PageParams = Depends(page_params),
    request: Request = None,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.VULN_VIEW)),
) -> Page[VulnerabilityRead]:
    rows, total = paginate(
        db, Vulnerability, params,
        searchable=("title", "cve_id", "description", "category"),
        filters=extra_filters(request),
    )
    return page_of([_read(v) for v in rows], total, params)


@router.get("/summary")
def vulnerability_summary(
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.VULN_VIEW)),
) -> dict:
    by_severity = {
        severity: int(db.scalar(
            select(func.count()).select_from(Vulnerability).where(
                Vulnerability.severity == severity,
                Vulnerability.status.in_(["open", "in_progress"]),
            )
        ) or 0)
        for severity in ("critical", "high", "medium", "low", "info")
    }
    by_status = {
        status: int(db.scalar(
            select(func.count()).select_from(Vulnerability).where(Vulnerability.status == status)
        ) or 0)
        for status in ("open", "in_progress", "remediated", "accepted", "false_positive")
    }
    exploitable = int(db.scalar(
        select(func.count()).select_from(Vulnerability).where(
            Vulnerability.exploit_available.is_(True),
            Vulnerability.status.in_(["open", "in_progress"]),
        )
    ) or 0)
    overdue = int(db.scalar(
        select(func.count()).select_from(Vulnerability).where(
            Vulnerability.due_at.is_not(None),
            Vulnerability.due_at < utcnow(),
            Vulnerability.status.in_(["open", "in_progress"]),
        )
    ) or 0)
    return {
        "by_severity": by_severity,
        "by_status": by_status,
        "exploitable": exploitable,
        "overdue": overdue,
        "total_open": sum(by_severity.values()),
    }


@router.post("", response_model=VulnerabilityRead, status_code=201)
def create_vulnerability(
    payload: VulnerabilityCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.VULN_MANAGE)),
) -> VulnerabilityRead:
    data = payload.model_dump(exclude={"asset_ids"})
    vuln = Vulnerability(**data)
    if payload.asset_ids:
        assets = list(db.scalars(select(Asset).where(Asset.id.in_(payload.asset_ids))).all())
        vuln.assets = assets
    db.add(vuln)
    db.flush()
    record_audit(
        db, action="vulnerability.create", user=actor, resource_type="vulnerability",
        resource_id=vuln.id, detail={"cve": vuln.cve_id}, request=request,
    )
    db.commit()
    db.refresh(vuln)
    return _read(vuln)


@router.get("/{vuln_id}", response_model=VulnerabilityRead)
def get_vulnerability(
    vuln_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.VULN_VIEW)),
) -> VulnerabilityRead:
    vuln = db.get(Vulnerability, vuln_id)
    if vuln is None:
        raise NotFoundError("Vulnerability not found.")
    return _read(vuln)


@router.patch("/{vuln_id}", response_model=VulnerabilityRead)
def update_vulnerability(
    vuln_id: uuid.UUID,
    payload: VulnerabilityUpdate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.VULN_MANAGE)),
) -> VulnerabilityRead:
    vuln = db.get(Vulnerability, vuln_id)
    if vuln is None:
        raise NotFoundError("Vulnerability not found.")
    data = payload.model_dump(exclude_unset=True, exclude={"asset_ids"})
    for key, value in data.items():
        setattr(vuln, key, value)
    if payload.asset_ids is not None:
        vuln.assets = list(db.scalars(select(Asset).where(Asset.id.in_(payload.asset_ids))).all())
    record_audit(
        db, action="vulnerability.update", user=actor, resource_type="vulnerability",
        resource_id=vuln.id, detail={"fields": sorted(data.keys())}, request=request,
    )
    db.commit()
    db.refresh(vuln)
    return _read(vuln)


@router.delete("/{vuln_id}", response_model=Message)
def delete_vulnerability(
    vuln_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.VULN_MANAGE)),
) -> Message:
    vuln = db.get(Vulnerability, vuln_id)
    if vuln is None:
        raise NotFoundError("Vulnerability not found.")
    db.delete(vuln)
    record_audit(
        db, action="vulnerability.delete", user=actor, resource_type="vulnerability",
        resource_id=vuln_id, request=request,
    )
    db.commit()
    return Message(message="Vulnerability deleted.")
