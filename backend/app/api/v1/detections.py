"""Detection rules, MITRE coverage and threat hunting."""
from __future__ import annotations

import time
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
from app.models.soc import DetectionRule, Event, HuntQuery
from app.schemas.common import Message
from app.schemas.soc import (
    DetectionRuleCreate,
    DetectionRuleRead,
    DetectionRuleUpdate,
    EventRead,
    HuntQueryRead,
    HuntRequest,
    HuntResult,
)
from app.services import detection, hunting

router = APIRouter(prefix="/detections", tags=["detections"])


@router.get("/rules", response_model=Page[DetectionRuleRead])
def list_rules(
    params: PageParams = Depends(page_params),
    request: Request = None,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.DETECTION_VIEW)),
) -> Page[DetectionRuleRead]:
    rows, total = paginate(
        db, DetectionRule, params,
        searchable=("name", "description"),
        filters=extra_filters(request),
        default_sort="created_at",
    )
    return page_of([DetectionRuleRead.model_validate(r) for r in rows], total, params)


@router.post("/rules", response_model=DetectionRuleRead, status_code=201)
def create_rule(
    payload: DetectionRuleCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.DETECTION_MANAGE)),
) -> DetectionRuleRead:
    rule = DetectionRule(**payload.model_dump())
    db.add(rule)
    db.flush()
    record_audit(
        db, action="detection_rule.create", user=actor, resource_type="detection_rule",
        resource_id=rule.id, detail={"name": rule.name}, request=request,
    )
    db.commit()
    db.refresh(rule)
    return DetectionRuleRead.model_validate(rule)


@router.patch("/rules/{rule_id}", response_model=DetectionRuleRead)
def update_rule(
    rule_id: uuid.UUID,
    payload: DetectionRuleUpdate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.DETECTION_MANAGE)),
) -> DetectionRuleRead:
    rule = db.get(DetectionRule, rule_id)
    if rule is None:
        raise NotFoundError("Detection rule not found.")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(rule, key, value)
    record_audit(
        db, action="detection_rule.update", user=actor, resource_type="detection_rule",
        resource_id=rule.id, request=request,
    )
    db.commit()
    db.refresh(rule)
    return DetectionRuleRead.model_validate(rule)


@router.delete("/rules/{rule_id}", response_model=Message)
def delete_rule(
    rule_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.DETECTION_MANAGE)),
) -> Message:
    rule = db.get(DetectionRule, rule_id)
    if rule is None:
        raise NotFoundError("Detection rule not found.")
    db.delete(rule)
    record_audit(
        db, action="detection_rule.delete", user=actor, resource_type="detection_rule",
        resource_id=rule_id, request=request,
    )
    db.commit()
    return Message(message="Detection rule deleted.")


@router.post("/run")
def run_detections(
    hours: int = 24,
    request: Request = None,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.DETECTION_MANAGE)),
) -> dict:
    result = detection.run_rules_over_recent(db, hours=hours)
    record_audit(
        db, action="detection.run", user=actor, resource_type="detection",
        detail=result, request=request,
    )
    db.commit()
    return result


@router.get("/mitre")
def mitre_coverage(
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.DETECTION_VIEW)),
) -> dict:
    tactics = [
        "Reconnaissance", "Resource Development", "Initial Access", "Execution",
        "Persistence", "Privilege Escalation", "Defense Evasion", "Credential Access",
        "Discovery", "Lateral Movement", "Collection", "Command and Control",
        "Exfiltration", "Impact",
    ]
    rules = db.scalars(select(DetectionRule).where(DetectionRule.enabled.is_(True))).all()
    coverage = {tactic: 0 for tactic in tactics}
    for rule in rules:
        for tactic in rule.mitre_tactics or []:
            if tactic in coverage:
                coverage[tactic] += 1
    return {
        "tactics": [{"name": t, "rules": coverage[t], "covered": coverage[t] > 0} for t in tactics],
        "total_rules": len(rules),
        "covered_tactics": sum(1 for v in coverage.values() if v > 0),
    }


# --------------------------------------------------------------------------
# Hunting
# --------------------------------------------------------------------------
@router.post("/hunts", response_model=HuntResult)
def run_hunt(
    payload: HuntRequest,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.HUNT_RUN)),
) -> HuntResult:
    started = time.perf_counter()
    events = hunting.run(db, payload.query, limit=payload.limit)
    duration_ms = int((time.perf_counter() - started) * 1000)

    if payload.save_as:
        saved = HuntQuery(
            name=payload.save_as,
            description=payload.description,
            query=payload.query,
            result_count=len(events),
            last_run_at=utcnow(),
            created_by=actor.full_name,
        )
        db.add(saved)

    record_audit(
        db, action="hunt.run", user=actor, resource_type="hunt",
        detail={"query": payload.query, "matches": len(events)}, request=request,
    )
    db.commit()
    return HuntResult(
        matched=len(events),
        events=[EventRead.model_validate(e) for e in events],
        query=payload.query,
        duration_ms=duration_ms,
    )


@router.get("/hunts", response_model=list[HuntQueryRead])
def list_hunts(
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.DETECTION_VIEW)),
) -> list[HuntQueryRead]:
    rows = db.scalars(select(HuntQuery).order_by(HuntQuery.created_at.desc())).all()
    return [HuntQueryRead.model_validate(h) for h in rows]


@router.delete("/hunts/{hunt_id}", response_model=Message)
def delete_hunt(
    hunt_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.HUNT_RUN)),
) -> Message:
    hunt = db.get(HuntQuery, hunt_id)
    if hunt is None:
        raise NotFoundError("Saved hunt not found.")
    db.delete(hunt)
    db.commit()
    return Message(message="Saved hunt deleted.")
