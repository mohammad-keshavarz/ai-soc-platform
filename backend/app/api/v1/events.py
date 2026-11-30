"""Event ingestion, log sources and telemetry search."""
from __future__ import annotations

import uuid
from datetime import datetime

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
from app.models.soc import Event, LogSource
from app.schemas.soc import (
    EventCreate,
    EventRead,
    IngestBatch,
    IngestResult,
    LogSourceCreate,
    LogSourceRead,
)
from app.services import detection
from app.services.realtime import manager

router = APIRouter(tags=["telemetry"])


def _ingest_one(db: Session, payload: EventCreate, source_override: str | None) -> Event:
    timestamp = payload.timestamp or utcnow()
    event = Event(
        timestamp=timestamp,
        ingested_at=utcnow(),
        source=source_override or payload.source,
        event_type=payload.event_type,
        severity=payload.severity,
        message=payload.message,
        src_ip=payload.src_ip,
        dst_ip=payload.dst_ip,
        src_port=payload.src_port,
        dst_port=payload.dst_port,
        protocol=payload.protocol,
        host=payload.host,
        user_name=payload.user_name,
        action=payload.action,
        outcome=payload.outcome,
        mitre_tactics=payload.mitre_tactics,
        raw=payload.raw,
        normalized={},
        asset_id=payload.asset_id,
    )
    db.add(event)
    return event


@router.get("/events", response_model=Page[EventRead])
def list_events(
    params: PageParams = Depends(page_params),
    request: Request = None,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.EVENT_VIEW)),
) -> Page[EventRead]:
    rows, total = paginate(
        db, Event, params,
        searchable=("message", "host", "src_ip", "dst_ip", "user_name", "event_type"),
        filters=extra_filters(request),
        default_sort="timestamp",
    )
    return page_of([EventRead.model_validate(e) for e in rows], total, params)


@router.post("/events", response_model=EventRead, status_code=201)
def ingest_event(
    payload: EventCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.EVENT_INGEST)),
) -> EventRead:
    event = _ingest_one(db, payload, None)
    db.flush()
    alerts = detection.evaluate_event(db, event)
    _touch_source(db, event.source)
    db.commit()
    db.refresh(event)
    for alert in alerts:
        manager.broadcast("alert.created", {"id": str(alert.id), "title": alert.title, "severity": alert.severity})
    manager.broadcast("event.ingested", {"id": str(event.id), "source": event.source, "severity": event.severity})
    return EventRead.model_validate(event)


@router.post("/events/ingest", response_model=IngestResult, status_code=202)
def ingest_batch(
    payload: IngestBatch,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.EVENT_INGEST)),
) -> IngestResult:
    created_alerts = 0
    sources: set[str] = set()
    for item in payload.events:
        event = _ingest_one(db, item, payload.source)
        db.flush()
        created_alerts += len(detection.evaluate_event(db, event))
        sources.add(event.source)
    for source in sources:
        _touch_source(db, source)
    record_audit(
        db, action="event.ingest", user=actor, resource_type="event",
        detail={"count": len(payload.events), "alerts": created_alerts}, request=request,
    )
    db.commit()
    if created_alerts:
        manager.broadcast("alert.created", {"count": created_alerts, "batch": True})
    return IngestResult(accepted=len(payload.events), alerts_created=created_alerts)


def _touch_source(db: Session, source_name: str) -> None:
    source = db.scalar(select(LogSource).where(LogSource.name == source_name))
    if source is None:
        source = LogSource(name=source_name, kind="syslog", parser="generic", status="healthy")
        db.add(source)
    source.events_count = (source.events_count or 0) + 1
    source.last_event_at = utcnow()
    source.status = "healthy"


@router.get("/events/{event_id}", response_model=EventRead)
def get_event(
    event_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.EVENT_VIEW)),
) -> EventRead:
    event = db.get(Event, event_id)
    if event is None:
        raise NotFoundError("Event not found.")
    return EventRead.model_validate(event)


@router.get("/events/stats/summary")
def event_stats(
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.EVENT_VIEW)),
) -> dict:
    by_severity = {
        severity: int(db.scalar(
            select(func.count()).select_from(Event).where(Event.severity == severity)
        ) or 0)
        for severity in ("critical", "high", "medium", "low", "info")
    }
    by_source = [
        {"name": name, "count": int(count)}
        for name, count in db.execute(
            select(Event.source, func.count()).group_by(Event.source).order_by(func.count().desc()).limit(10)
        ).all()
    ]
    return {"by_severity": by_severity, "by_source": by_source}


# --------------------------------------------------------------------------
# Log sources
# --------------------------------------------------------------------------
@router.get("/log-sources", response_model=list[LogSourceRead])
def list_log_sources(
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.EVENT_VIEW)),
) -> list[LogSourceRead]:
    rows = db.scalars(select(LogSource).order_by(LogSource.name)).all()
    return [LogSourceRead.model_validate(s) for s in rows]


@router.post("/log-sources", response_model=LogSourceRead, status_code=201)
def create_log_source(
    payload: LogSourceCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.EVENT_MANAGE)),
) -> LogSourceRead:
    source = LogSource(**payload.model_dump())
    db.add(source)
    db.flush()
    record_audit(
        db, action="log_source.create", user=actor, resource_type="log_source",
        resource_id=source.id, detail={"name": source.name}, request=request,
    )
    db.commit()
    db.refresh(source)
    return LogSourceRead.model_validate(source)
