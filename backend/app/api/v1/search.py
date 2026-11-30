"""Global search across SOC entities."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require
from app.core.permissions import Permission
from app.db.session import get_db
from app.models.identity import User
from app.models.soc import Alert, Asset, Event, Incident, ThreatIndicator, Vulnerability

router = APIRouter(prefix="/search", tags=["search"])


@router.get("")
def global_search(
    q: str = Query(min_length=2, max_length=200),
    limit: int = Query(default=5, ge=1, le=20),
    db: Session = Depends(get_db),
    user: User = Depends(require(Permission.DASHBOARD_VIEW)),
) -> dict:
    pattern = f"%{q}%"
    permissions = user.permission_codes
    results: dict[str, list[dict]] = {}

    if Permission.ASSET_VIEW in permissions:
        results["assets"] = [
            {"id": str(a.id), "title": a.name, "subtitle": a.ip_address or a.hostname or "",
             "severity": a.criticality, "href": f"/assets/{a.id}"}
            for a in db.scalars(
                select(Asset).where(Asset.name.ilike(pattern) | Asset.ip_address.ilike(pattern) | Asset.hostname.ilike(pattern)).limit(limit)
            ).all()
        ]

    if Permission.ALERT_VIEW in permissions:
        results["alerts"] = [
            {"id": str(a.id), "title": a.title, "subtitle": a.status,
             "severity": a.severity, "href": f"/alerts/{a.id}"}
            for a in db.scalars(select(Alert).where(Alert.title.ilike(pattern)).limit(limit)).all()
        ]

    if Permission.INCIDENT_VIEW in permissions:
        results["incidents"] = [
            {"id": str(i.id), "title": f"{i.reference} · {i.title}", "subtitle": i.status,
             "severity": i.severity, "href": f"/incidents/{i.id}"}
            for i in db.scalars(
                select(Incident).where(Incident.title.ilike(pattern) | Incident.reference.ilike(pattern)).limit(limit)
            ).all()
        ]

    if Permission.VULN_VIEW in permissions:
        results["vulnerabilities"] = [
            {"id": str(v.id), "title": v.cve_id or v.title, "subtitle": v.status,
             "severity": v.severity, "href": f"/vulnerabilities/{v.id}"}
            for v in db.scalars(
                select(Vulnerability).where(Vulnerability.title.ilike(pattern) | Vulnerability.cve_id.ilike(pattern)).limit(limit)
            ).all()
        ]

    if Permission.INTEL_VIEW in permissions:
        results["intel"] = [
            {"id": str(i.id), "title": i.value, "subtitle": i.indicator_type,
             "severity": i.severity, "href": f"/threat-intel/{i.id}"}
            for i in db.scalars(select(ThreatIndicator).where(ThreatIndicator.value.ilike(pattern)).limit(limit)).all()
        ]

    if Permission.EVENT_VIEW in permissions:
        results["events"] = [
            {"id": str(e.id), "title": e.message[:90] or e.event_type, "subtitle": e.source,
             "severity": e.severity, "href": f"/siem/events/{e.id}"}
            for e in db.scalars(
                select(Event).where(Event.message.ilike(pattern) | Event.host.ilike(pattern)).limit(limit)
            ).all()
        ]

    total = sum(len(v) for v in results.values())
    return {"query": q, "total": total, "groups": results}
