"""Incident lifecycle, timeline and evidence chain of custody."""
from __future__ import annotations

import hashlib
import uuid
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.crud import extra_filters, page_of, paginate
from app.api.deps import record_audit, require
from app.core.config import DATA_DIR
from app.core.exceptions import ConflictError, NotFoundError, ValidationError
from app.core.pagination import Page, PageParams, page_params
from app.core.permissions import Permission
from app.core.security import utcnow
from app.db.session import get_db
from app.models.identity import User
from app.models.soc import Evidence, Incident, IncidentTimelineEntry
from app.schemas.soc import (
    EvidenceCreate,
    EvidenceRead,
    IncidentCreate,
    IncidentDetail,
    IncidentRead,
    IncidentUpdate,
    TimelineEntryCreate,
    TimelineEntryRead,
)
from app.services.realtime import manager

router = APIRouter(prefix="/incidents", tags=["incidents"])

EVIDENCE_DIR = DATA_DIR / "evidence"

STATUS_FLOW = ["new", "triage", "investigating", "contained", "resolved", "closed"]


def next_reference(db: Session) -> str:
    year = datetime.now().year
    count = int(db.scalar(select(func.count()).select_from(Incident)) or 0) + 1
    reference = f"INC-{year}-{count:04d}"
    while db.scalar(select(Incident).where(Incident.reference == reference)):
        count += 1
        reference = f"INC-{year}-{count:04d}"
    return reference


def _detail(incident: Incident) -> IncidentDetail:
    data = IncidentDetail.model_validate(incident)
    data.timeline = [
        TimelineEntryRead.model_validate(t)
        for t in sorted(incident.timeline, key=lambda x: x.created_at)
    ]
    data.evidence = [EvidenceRead.model_validate(e) for e in incident.evidence]
    return data


@router.get("", response_model=Page[IncidentRead])
def list_incidents(
    params: PageParams = Depends(page_params),
    request: Request = None,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.INCIDENT_VIEW)),
) -> Page[IncidentRead]:
    rows, total = paginate(
        db, Incident, params,
        searchable=("reference", "title", "description", "category"),
        filters=extra_filters(request),
    )
    return page_of([IncidentRead.model_validate(i) for i in rows], total, params)


@router.get("/summary")
def incident_summary(
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.INCIDENT_VIEW)),
) -> dict:
    by_status = {
        s: int(db.scalar(select(func.count()).select_from(Incident).where(Incident.status == s)) or 0)
        for s in STATUS_FLOW
    }
    by_severity = {
        s: int(db.scalar(
            select(func.count()).select_from(Incident).where(
                Incident.severity == s, Incident.status.notin_(["resolved", "closed"])
            )
        ) or 0)
        for s in ("critical", "high", "medium", "low")
    }
    open_total = int(db.scalar(
        select(func.count()).select_from(Incident).where(Incident.status.notin_(["resolved", "closed"]))
    ) or 0)
    return {"by_status": by_status, "by_severity": by_severity, "open_total": open_total}


@router.post("", response_model=IncidentDetail, status_code=201)
def create_incident(
    payload: IncidentCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INCIDENT_MANAGE)),
) -> IncidentDetail:
    data = payload.model_dump(exclude={"alert_ids", "detected_at"})
    incident = Incident(
        **data,
        reference=next_reference(db),
        status="new",
        detected_at=payload.detected_at or utcnow(),
        reporter=actor.full_name,
    )
    db.add(incident)
    db.flush()

    db.add(
        IncidentTimelineEntry(
            incident_id=incident.id,
            created_at=utcnow(),
            kind="system",
            message=f"Incident {incident.reference} opened.",
            actor=actor.full_name,
            detail={},
        )
    )
    for alert_id in payload.alert_ids:
        from app.models.soc import Alert

        alert = db.get(Alert, alert_id)
        if alert:
            alert.incident_id = incident.id
            alert.status = "investigating"

    record_audit(
        db, action="incident.create", user=actor, resource_type="incident",
        resource_id=incident.id, detail={"reference": incident.reference}, request=request,
    )
    db.commit()
    db.refresh(incident)
    manager.broadcast("incident.created", {"id": str(incident.id), "reference": incident.reference})
    return _detail(incident)


@router.get("/{incident_id}", response_model=IncidentDetail)
def get_incident(
    incident_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.INCIDENT_VIEW)),
) -> IncidentDetail:
    incident = db.get(Incident, incident_id)
    if incident is None:
        raise NotFoundError("Incident not found.")
    return _detail(incident)


@router.patch("/{incident_id}", response_model=IncidentDetail)
def update_incident(
    incident_id: uuid.UUID,
    payload: IncidentUpdate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INCIDENT_MANAGE)),
) -> IncidentDetail:
    incident = db.get(Incident, incident_id)
    if incident is None:
        raise NotFoundError("Incident not found.")

    data = payload.model_dump(exclude_unset=True)
    previous_status = incident.status
    for key, value in data.items():
        setattr(incident, key, value)

    if "status" in data and data["status"] != previous_status:
        if data["status"] == "contained":
            incident.contained_at = utcnow()
        elif data["status"] == "resolved":
            incident.resolved_at = utcnow()
        elif data["status"] == "closed":
            incident.closed_at = utcnow()
        db.add(
            IncidentTimelineEntry(
                incident_id=incident.id,
                created_at=utcnow(),
                kind="status",
                message=f"Status changed from '{previous_status}' to '{data['status']}'.",
                actor=actor.full_name,
                detail={"from": previous_status, "to": data["status"]},
            )
        )

    record_audit(
        db, action="incident.update", user=actor, resource_type="incident",
        resource_id=incident.id, detail={"fields": sorted(data.keys())}, request=request,
    )
    db.commit()
    db.refresh(incident)
    manager.broadcast("incident.updated", {"id": str(incident.id), "status": incident.status})
    return _detail(incident)


@router.post("/{incident_id}/timeline", response_model=TimelineEntryRead, status_code=201)
def add_timeline_entry(
    incident_id: uuid.UUID,
    payload: TimelineEntryCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INCIDENT_MANAGE)),
) -> TimelineEntryRead:
    incident = db.get(Incident, incident_id)
    if incident is None:
        raise NotFoundError("Incident not found.")
    entry = IncidentTimelineEntry(
        incident_id=incident.id,
        created_at=utcnow(),
        kind=payload.kind,
        message=payload.message,
        actor=actor.full_name,
        detail=payload.detail,
    )
    db.add(entry)
    record_audit(
        db, action="incident.timeline.add", user=actor, resource_type="incident",
        resource_id=incident.id, detail={"kind": payload.kind}, request=request,
    )
    db.commit()
    db.refresh(entry)
    return TimelineEntryRead.model_validate(entry)


@router.post("/{incident_id}/evidence", response_model=EvidenceRead, status_code=201)
def add_evidence(
    incident_id: uuid.UUID,
    payload: EvidenceCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INCIDENT_MANAGE)),
) -> EvidenceRead:
    incident = db.get(Incident, incident_id)
    if incident is None:
        raise NotFoundError("Incident not found.")
    evidence = Evidence(
        **payload.model_dump(exclude={"incident_id", "collected_by"}),
        incident_id=incident.id,
        collected_at=utcnow(),
        collected_by=payload.collected_by or actor.full_name,
        chain_of_custody=[
            {"at": utcnow().isoformat(), "actor": actor.full_name, "action": "registered"}
        ],
        integrity_verified=bool(payload.sha256),
    )
    db.add(evidence)
    record_audit(
        db, action="evidence.add", user=actor, resource_type="evidence",
        resource_id=evidence.id, detail={"incident": incident.reference}, request=request,
    )
    db.commit()
    db.refresh(evidence)
    return EvidenceRead.model_validate(evidence)


@router.post("/{incident_id}/evidence/upload", response_model=EvidenceRead, status_code=201)
def upload_evidence(
    incident_id: uuid.UUID,
    request: Request,
    file: UploadFile = File(...),
    name: str | None = Form(None),
    description: str | None = Form(None),
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INCIDENT_MANAGE)),
) -> EvidenceRead:
    incident = db.get(Incident, incident_id)
    if incident is None:
        raise NotFoundError("Incident not found.")
    if not file.filename:
        raise ValidationError("A file name is required.")

    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
    safe_name = Path(file.filename).name
    stored_name = f"{uuid.uuid4().hex}-{safe_name}"
    target = EVIDENCE_DIR / stored_name

    digest = hashlib.sha256()
    size = 0
    with target.open("wb") as handle:
        while chunk := file.file.read(1024 * 1024):
            digest.update(chunk)
            size += len(chunk)
            handle.write(chunk)

    evidence = Evidence(
        incident_id=incident.id,
        name=name or safe_name,
        kind="file",
        description=description,
        sha256=digest.hexdigest(),
        size_bytes=size,
        storage_path=str(target.relative_to(DATA_DIR.parent)),
        collected_by=actor.full_name,
        collected_at=utcnow(),
        chain_of_custody=[
            {"at": utcnow().isoformat(), "actor": actor.full_name, "action": "uploaded",
             "sha256": digest.hexdigest()}
        ],
        integrity_verified=True,
    )
    db.add(evidence)
    db.add(
        IncidentTimelineEntry(
            incident_id=incident.id,
            created_at=utcnow(),
            kind="evidence",
            message=f"Evidence '{evidence.name}' uploaded ({size} bytes).",
            actor=actor.full_name,
            detail={"sha256": evidence.sha256},
        )
    )
    record_audit(
        db, action="evidence.upload", user=actor, resource_type="evidence",
        resource_id=evidence.id, detail={"sha256": evidence.sha256, "size": size}, request=request,
    )
    db.commit()
    db.refresh(evidence)
    return EvidenceRead.model_validate(evidence)


@router.post("/{incident_id}/evidence/{evidence_id}/verify", response_model=EvidenceRead)
def verify_evidence(
    incident_id: uuid.UUID,
    evidence_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.INCIDENT_MANAGE)),
) -> EvidenceRead:
    evidence = db.get(Evidence, evidence_id)
    if evidence is None or evidence.incident_id != incident_id:
        raise NotFoundError("Evidence not found for this incident.")
    if not evidence.storage_path:
        raise ConflictError("This evidence has no stored artifact to verify.")

    path = Path(evidence.storage_path)
    if not path.is_absolute():
        path = DATA_DIR.parent / path
    if not path.exists():
        evidence.integrity_verified = False
        evidence.chain_of_custody = [
            *evidence.chain_of_custody,
            {"at": utcnow().isoformat(), "actor": actor.full_name, "action": "verify_failed",
             "reason": "artifact missing"},
        ]
        db.commit()
        raise NotFoundError("Stored artifact is missing; integrity cannot be verified.")

    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while chunk := handle.read(1024 * 1024):
            digest.update(chunk)
    matches = digest.hexdigest() == evidence.sha256
    evidence.integrity_verified = matches
    evidence.chain_of_custody = [
        *evidence.chain_of_custody,
        {
            "at": utcnow().isoformat(),
            "actor": actor.full_name,
            "action": "verified" if matches else "verify_failed",
            "sha256": digest.hexdigest(),
        },
    ]
    record_audit(
        db, action="evidence.verify", user=actor, resource_type="evidence",
        resource_id=evidence.id, status="success" if matches else "failure",
        detail={"matches": matches}, request=request,
    )
    db.commit()
    db.refresh(evidence)
    return EvidenceRead.model_validate(evidence)
