"""Threat intelligence indicators and local correlation."""
from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.crud import extra_filters, page_of, paginate
from app.api.deps import record_audit, require
from app.core.exceptions import ConflictError, NotFoundError
from app.core.pagination import Page, PageParams, page_params
from app.core.permissions import Permission
from app.core.security import utcnow
from app.db.session import get_db
from app.models.identity import User
from app.models.soc import Event, ThreatIndicator
from app.schemas.common import Message
from app.schemas.soc import IndicatorCreate, IndicatorRead, IndicatorUpdate

router = APIRouter(prefix="/intel", tags=["threat-intelligence"])


@router.get("", response_model=Page[IndicatorRead])
def list_indicators(
    params: PageParams = Depends(page_params),
    request: Request = None,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.INTEL_VIEW)),
) -> Page[IndicatorRead]:
    rows, total = paginate(
        db, ThreatIndicator, params,
        searchable=("value", "description", "actor", "campaign", "source"),
        filters=extra_filters(request),
    )
    return page_of([IndicatorRead.model_validate(i) for i in rows], total, params)


@router.get("/summary")
def intel_summary(
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.INTEL_VIEW)),
) -> dict:
    by_type = [
        {"name": name, "count": int(count)}
        for name, count in db.execute(
            select(ThreatIndicator.indicator_type, func.count())
            .group_by(ThreatIndicator.indicator_type)
            .order_by(func.count().desc())
        ).all()
    ]
    by_severity = {
        s: int(db.scalar(
            select(func.count()).select_from(ThreatIndicator).where(ThreatIndicator.severity == s)
        ) or 0)
        for s in ("critical", "high", "medium", "low")
    }
    total = int(db.scalar(select(func.count()).select_from(ThreatIndicator)) or 0)
    high_conf = int(db.scalar(
        select(func.count()).select_from(ThreatIndicator).where(ThreatIndicator.confidence >= 80)
    ) or 0)
    return {"by_type": by_type, "by_severity": by_severity, "total": total, "high_confidence": high_conf}


@router.post("", response_model=IndicatorRead, status_code=201)
def create_indicator(
    payload: IndicatorCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INTEL_MANAGE)),
) -> IndicatorRead:
    duplicate = db.scalar(
        select(ThreatIndicator).where(
            ThreatIndicator.indicator_type == payload.indicator_type,
            ThreatIndicator.value == payload.value,
        )
    )
    if duplicate:
        raise ConflictError("This indicator already exists.")
    indicator = ThreatIndicator(**payload.model_dump())
    if indicator.first_seen is None:
        indicator.first_seen = utcnow()
    indicator.last_seen = indicator.last_seen or utcnow()
    db.add(indicator)
    db.flush()
    record_audit(
        db, action="intel.create", user=actor, resource_type="indicator",
        resource_id=indicator.id, detail={"type": indicator.indicator_type}, request=request,
    )
    db.commit()
    db.refresh(indicator)
    return IndicatorRead.model_validate(indicator)


class IndicatorImport(BaseModel):
    indicators: list[IndicatorCreate] = Field(min_length=1, max_length=1000)


@router.post("/import", response_model=dict, status_code=201)
def import_indicators(
    payload: IndicatorImport,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INTEL_MANAGE)),
) -> dict:
    created = 0
    skipped = 0
    for item in payload.indicators:
        exists = db.scalar(
            select(ThreatIndicator.id).where(
                ThreatIndicator.indicator_type == item.indicator_type,
                ThreatIndicator.value == item.value,
            )
        )
        if exists:
            skipped += 1
            continue
        indicator = ThreatIndicator(**item.model_dump())
        indicator.first_seen = indicator.first_seen or utcnow()
        indicator.last_seen = indicator.last_seen or utcnow()
        db.add(indicator)
        created += 1
    record_audit(
        db, action="intel.import", user=actor, resource_type="indicator",
        detail={"created": created, "skipped": skipped}, request=request,
    )
    db.commit()
    return {"created": created, "skipped": skipped}


@router.get("/{indicator_id}", response_model=IndicatorRead)
def get_indicator(
    indicator_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.INTEL_VIEW)),
) -> IndicatorRead:
    indicator = db.get(ThreatIndicator, indicator_id)
    if indicator is None:
        raise NotFoundError("Indicator not found.")
    return IndicatorRead.model_validate(indicator)


@router.patch("/{indicator_id}", response_model=IndicatorRead)
def update_indicator(
    indicator_id: uuid.UUID,
    payload: IndicatorUpdate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INTEL_MANAGE)),
) -> IndicatorRead:
    indicator = db.get(ThreatIndicator, indicator_id)
    if indicator is None:
        raise NotFoundError("Indicator not found.")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(indicator, key, value)
    record_audit(
        db, action="intel.update", user=actor, resource_type="indicator",
        resource_id=indicator.id, request=request,
    )
    db.commit()
    db.refresh(indicator)
    return IndicatorRead.model_validate(indicator)


@router.delete("/{indicator_id}", response_model=Message)
def delete_indicator(
    indicator_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INTEL_MANAGE)),
) -> Message:
    indicator = db.get(ThreatIndicator, indicator_id)
    if indicator is None:
        raise NotFoundError("Indicator not found.")
    db.delete(indicator)
    record_audit(
        db, action="intel.delete", user=actor, resource_type="indicator",
        resource_id=indicator_id, request=request,
    )
    db.commit()
    return Message(message="Indicator deleted.")


@router.post("/{indicator_id}/enrich", response_model=IndicatorRead)
def enrich_indicator(
    indicator_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INTEL_MANAGE)),
) -> IndicatorRead:
    """Local correlation only — no data leaves the platform.

    Counts how many stored events reference the indicator and records the result
    in ``enrichment``. External enrichment requires a configured integration.
    """
    indicator = db.get(ThreatIndicator, indicator_id)
    if indicator is None:
        raise NotFoundError("Indicator not found.")

    value = indicator.value
    conditions = [
        Event.src_ip == value,
        Event.dst_ip == value,
        Event.host == value,
        Event.user_name == value,
    ]
    if indicator.indicator_type in {"md5", "sha1", "sha256", "filename", "url"}:
        conditions.append(Event.message.ilike(f"%{value}%"))

    matches = int(db.scalar(select(func.count()).select_from(Event).where(or_(*conditions))) or 0)
    indicator.enrichment = {
        **(indicator.enrichment or {}),
        "local_event_matches": matches,
        "last_correlated_at": utcnow().isoformat(),
        "sources": ["local_telemetry"],
    }
    record_audit(
        db, action="intel.enrich", user=actor, resource_type="indicator",
        resource_id=indicator.id, detail={"matches": matches}, request=request,
    )
    db.commit()
    db.refresh(indicator)
    return IndicatorRead.model_validate(indicator)
