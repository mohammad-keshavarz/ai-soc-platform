"""Alert triage."""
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
from app.models.soc import Alert, Event, Incident
from app.schemas.soc import AlertCreate, AlertRead, AlertUpdate, IncidentCreate, IncidentRead
from app.services import approvals
from app.services.realtime import manager

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=Page[AlertRead])
def list_alerts(
    params: PageParams = Depends(page_params),
    request: Request = None,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.ALERT_VIEW)),
) -> Page[AlertRead]:
    rows, total = paginate(
        db, Alert, params,
        searchable=("title", "description", "rule_name", "source"),
        filters=extra_filters(request),
        default_sort="created_at",
    )
    return page_of([AlertRead.model_validate(a) for a in rows], total, params)


@router.get("/summary")
def alert_summary(
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.ALERT_VIEW)),
) -> dict:
    by_severity = {
        s: int(db.scalar(
            select(func.count()).select_from(Alert).where(
                Alert.severity == s, Alert.status.in_(["open", "acknowledged", "investigating"])
            )
        ) or 0)
        for s in ("critical", "high", "medium", "low")
    }
    by_status = {
        s: int(db.scalar(select(func.count()).select_from(Alert).where(Alert.status == s)) or 0)
        for s in ("open", "acknowledged", "investigating", "closed", "false_positive")
    }
    return {"by_severity": by_severity, "by_status": by_status, "total_open": sum(by_severity.values())}


@router.post("", response_model=AlertRead, status_code=201)
def create_alert(
    payload: AlertCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.ALERT_MANAGE)),
) -> AlertRead:
    alert = Alert(
        **payload.model_dump(),
        status="open",
        confidence=60,
        risk_score=50.0,
    )
    db.add(alert)
    db.flush()
    record_audit(
        db, action="alert.create", user=actor, resource_type="alert",
        resource_id=alert.id, detail={"title": alert.title}, request=request,
    )
    db.commit()
    db.refresh(alert)
    manager.broadcast("alert.created", {"id": str(alert.id), "title": alert.title, "severity": alert.severity})
    return AlertRead.model_validate(alert)


@router.get("/{alert_id}", response_model=AlertRead)
def get_alert(
    alert_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.ALERT_VIEW)),
) -> AlertRead:
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise NotFoundError("Alert not found.")
    return AlertRead.model_validate(alert)


@router.get("/{alert_id}/events", response_model=list[dict])
def alert_events(
    alert_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.ALERT_VIEW)),
) -> list[dict]:
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise NotFoundError("Alert not found.")
    ids = []
    for raw in alert.event_ids or []:
        try:
            ids.append(uuid.UUID(str(raw)))
        except ValueError:
            continue
    if not ids:
        return []
    events = db.scalars(select(Event).where(Event.id.in_(ids)).order_by(Event.timestamp.desc())).all()
    return [
        {
            "id": str(e.id),
            "timestamp": e.timestamp.isoformat(),
            "source": e.source,
            "event_type": e.event_type,
            "severity": e.severity,
            "message": e.message,
            "src_ip": e.src_ip,
            "dst_ip": e.dst_ip,
            "host": e.host,
        }
        for e in events
    ]


@router.patch("/{alert_id}", response_model=AlertRead)
def update_alert(
    alert_id: uuid.UUID,
    payload: AlertUpdate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.ALERT_MANAGE)),
) -> AlertRead:
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise NotFoundError("Alert not found.")

    data = payload.model_dump(exclude_unset=True)
    if "status" in data:
        alert.status = data["status"]
        if data["status"] == "acknowledged" and alert.acknowledged_at is None:
            alert.acknowledged_at = utcnow()
        if data["status"] in {"closed", "false_positive"}:
            alert.closed_at = utcnow()
    if "assignee_id" in data:
        alert.assignee_id = data["assignee_id"]
    if "severity" in data:
        alert.severity = data["severity"]
    if "description" in data:
        alert.description = data["description"]

    record_audit(
        db, action="alert.update", user=actor, resource_type="alert",
        resource_id=alert.id, detail={"fields": sorted(data.keys())}, request=request,
    )
    db.commit()
    db.refresh(alert)
    manager.broadcast("alert.updated", {"id": str(alert.id), "status": alert.status})
    return AlertRead.model_validate(alert)


@router.post("/{alert_id}/promote", response_model=IncidentRead, status_code=201)
def promote_to_incident(
    alert_id: uuid.UUID,
    payload: IncidentCreate | None = None,
    request: Request = None,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INCIDENT_MANAGE)),
) -> IncidentRead:
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise NotFoundError("Alert not found.")
    if alert.incident_id:
        raise NotFoundError("This alert is already linked to an incident.")

    from app.api.v1.incidents import next_reference

    incident = Incident(
        reference=next_reference(db),
        title=payload.title if payload else alert.title,
        description=(payload.description if payload else alert.description),
        severity=payload.severity if payload else alert.severity,
        priority=payload.priority if payload else "P3",
        status="triage",
        category=payload.category if payload else "other",
        asset_id=payload.asset_id if payload else alert.asset_id,
        assignee_id=payload.assignee_id if payload else alert.assignee_id,
        mitre_tactics=payload.mitre_tactics if payload else list(alert.mitre_tactics or []),
        tags=payload.tags if payload else [],
        detected_at=alert.created_at,
        reporter=actor.full_name,
    )
    db.add(incident)
    db.flush()
    alert.incident_id = incident.id
    alert.status = "investigating"

    from app.models.soc import IncidentTimelineEntry

    db.add(
        IncidentTimelineEntry(
            incident_id=incident.id,
            created_at=utcnow(),
            kind="system",
            message=f"Incident created from alert '{alert.title}'.",
            actor=actor.full_name,
            detail={"alert_id": str(alert.id)},
        )
    )
    record_audit(
        db, action="incident.create_from_alert", user=actor, resource_type="incident",
        resource_id=incident.id, detail={"alert_id": str(alert.id)}, request=request,
    )
    db.commit()
    db.refresh(incident)
    manager.broadcast("incident.created", {"id": str(incident.id), "reference": incident.reference})
    return IncidentRead.model_validate(incident)


@router.post("/{alert_id}/close", response_model=dict, status_code=202)
def request_close_alert(
    alert_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.ALERT_MANAGE)),
) -> dict:
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise NotFoundError("Alert not found.")
    approval = approvals.create_request(
        db,
        action="alert.close",
        title=f"Close alert '{alert.title}'",
        user=actor,
        resource_type="alert",
        resource_id=str(alert.id),
        reason="Closing a detection result is recorded for audit.",
        payload={"alert_id": str(alert.id)},
        risk_level="low",
    )
    db.commit()
    return {"status": "approval_required", "approval_id": str(approval.id)}
