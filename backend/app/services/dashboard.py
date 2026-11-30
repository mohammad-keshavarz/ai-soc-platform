"""Dashboard aggregation service (all numbers come from live tables)."""
from __future__ import annotations

from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import as_aware, utcnow
from app.models.automation import (
    AgentTask,
    ApprovalRequest,
    Playbook,
)
from app.models.soc import (
    Alert,
    Asset,
    DetectionRule,
    Event,
    Incident,
    ThreatIndicator,
    Vulnerability,
)


def _count(db: Session, stmt) -> int:
    return int(db.scalar(stmt) or 0)


def stats(db: Session) -> dict:
    now = utcnow()
    day_ago = now - timedelta(hours=24)

    mtta = db.scalar(
        select(func.avg(func.julianday(Alert.acknowledged_at) - func.julianday(Alert.created_at)))
        .where(Alert.acknowledged_at.is_not(None))
    ) if db.bind.dialect.name == "sqlite" else db.scalar(
        select(func.avg(func.extract("epoch", Alert.acknowledged_at - Alert.created_at)))
        .where(Alert.acknowledged_at.is_not(None))
    )

    mttr = db.scalar(
        select(func.avg(func.julianday(Incident.closed_at) - func.julianday(Incident.detected_at)))
        .where(Incident.closed_at.is_not(None), Incident.detected_at.is_not(None))
    ) if db.bind.dialect.name == "sqlite" else db.scalar(
        select(func.avg(func.extract("epoch", Incident.closed_at - Incident.detected_at)))
        .where(Incident.closed_at.is_not(None), Incident.detected_at.is_not(None))
    )

    is_sqlite = db.bind.dialect.name == "sqlite"
    mtta_minutes = round(float(mtta) * 24 * 60, 1) if (mtta and is_sqlite) else (
        round(float(mtta) / 60, 1) if mtta else None
    )
    mttr_hours = round(float(mttr) * 24, 2) if (mttr and is_sqlite) else (
        round(float(mttr) / 3600, 2) if mttr else None
    )

    return {
        "assets_total": _count(db, select(func.count()).select_from(Asset)),
        "assets_critical": _count(
            db, select(func.count()).select_from(Asset).where(Asset.criticality == "critical")
        ),
        "vulnerabilities_open": _count(
            db,
            select(func.count()).select_from(Vulnerability).where(
                Vulnerability.status.in_(["open", "in_progress"])
            ),
        ),
        "vulnerabilities_critical": _count(
            db,
            select(func.count()).select_from(Vulnerability).where(
                Vulnerability.severity == "critical",
                Vulnerability.status.in_(["open", "in_progress"]),
            ),
        ),
        "events_24h": _count(
            db, select(func.count()).select_from(Event).where(Event.timestamp >= day_ago)
        ),
        "alerts_open": _count(
            db,
            select(func.count()).select_from(Alert).where(
                Alert.status.in_(["open", "acknowledged", "investigating"])
            ),
        ),
        "alerts_critical": _count(
            db,
            select(func.count()).select_from(Alert).where(
                Alert.severity == "critical",
                Alert.status.in_(["open", "acknowledged", "investigating"]),
            ),
        ),
        "incidents_open": _count(
            db,
            select(func.count()).select_from(Incident).where(
                Incident.status.in_(["new", "triage", "investigating", "contained"])
            ),
        ),
        "incidents_p1": _count(
            db,
            select(func.count()).select_from(Incident).where(
                Incident.priority == "P1",
                Incident.status.in_(["new", "triage", "investigating", "contained"]),
            ),
        ),
        "indicators_active": _count(
            db,
            select(func.count()).select_from(ThreatIndicator).where(ThreatIndicator.status == "active"),
        ),
        "rules_enabled": _count(
            db, select(func.count()).select_from(DetectionRule).where(DetectionRule.enabled.is_(True))
        ),
        "playbooks_enabled": _count(
            db, select(func.count()).select_from(Playbook).where(Playbook.enabled.is_(True))
        ),
        "pending_approvals": _count(
            db,
            select(func.count()).select_from(ApprovalRequest).where(ApprovalRequest.status == "pending"),
        ),
        "agent_tasks_24h": _count(
            db,
            select(func.count()).select_from(AgentTask).where(AgentTask.created_at >= day_ago),
        ),
        "mean_time_to_acknowledge_minutes": mtta_minutes,
        "mean_time_to_resolve_hours": mttr_hours,
    }


def _bucket_counts(values: list, buckets: int, step: timedelta, start) -> list[dict]:
    series = []
    for i in range(buckets):
        bucket_start = start + step * i
        bucket_end = bucket_start + step
        count = sum(1 for v in values if v and bucket_start <= as_aware(v) < bucket_end)
        series.append({"bucket": bucket_start.isoformat(), "count": count})
    return series


def overview(db: Session) -> dict:
    now = utcnow()
    s = stats(db)

    alerts_by_severity = [
        {"severity": severity, "count": _count(
            db,
            select(func.count()).select_from(Alert).where(
                Alert.severity == severity,
                Alert.status.in_(["open", "acknowledged", "investigating"]),
            ),
        )}
        for severity in ("critical", "high", "medium", "low")
    ]

    incidents_by_status = [
        {"severity": status, "count": _count(
            db, select(func.count()).select_from(Incident).where(Incident.status == status)
        )}
        for status in ("new", "triage", "investigating", "contained", "resolved", "closed")
    ]

    day_start = now - timedelta(hours=23)
    event_ts = list(db.scalars(select(Event.timestamp).where(Event.timestamp >= day_start)).all())
    events_timeline = _bucket_counts(event_ts, 24, timedelta(hours=1), day_start.replace(minute=0, second=0, microsecond=0))

    alert_start = now - timedelta(days=13)
    alert_ts = list(db.scalars(select(Alert.created_at).where(Alert.created_at >= alert_start)).all())
    alerts_timeline = _bucket_counts(alert_ts, 14, timedelta(days=1), alert_start.replace(hour=0, minute=0, second=0, microsecond=0))

    tactic_counter: dict[str, int] = {}
    for tactics in db.scalars(
        select(Alert.mitre_tactics).where(Alert.created_at >= now - timedelta(days=30))
    ).all():
        for tactic in tactics or []:
            tactic_counter[tactic] = tactic_counter.get(tactic, 0) + 1
    top_mitre = [
        {"name": name, "count": count}
        for name, count in sorted(tactic_counter.items(), key=lambda kv: kv[1], reverse=True)[:8]
    ]

    recent_alerts = [
        {
            "id": str(a.id),
            "title": a.title,
            "severity": a.severity,
            "status": a.status,
            "created_at": a.created_at.isoformat(),
        }
        for a in db.scalars(select(Alert).order_by(Alert.created_at.desc()).limit(6)).all()
    ]
    recent_incidents = [
        {
            "id": str(i.id),
            "reference": i.reference,
            "title": i.title,
            "severity": i.severity,
            "status": i.status,
            "priority": i.priority,
            "created_at": i.created_at.isoformat(),
        }
        for i in db.scalars(select(Incident).order_by(Incident.created_at.desc()).limit(6)).all()
    ]
    recent_agent_tasks = [
        {
            "id": str(t.id),
            "agent_key": t.agent_key,
            "task_type": t.task_type,
            "status": t.status,
            "confidence": t.confidence,
            "created_at": t.created_at.isoformat(),
        }
        for t in db.scalars(select(AgentTask).order_by(AgentTask.created_at.desc()).limit(6)).all()
    ]

    asset_health = [
        {"name": status, "count": _count(
            db, select(func.count()).select_from(Asset).where(Asset.status == status)
        )}
        for status in ("active", "inactive", "isolated", "decommissioned")
    ]

    return {
        "stats": s,
        "alerts_by_severity": alerts_by_severity,
        "incidents_by_status": incidents_by_status,
        "events_timeline": events_timeline,
        "alerts_timeline": alerts_timeline,
        "top_mitre": top_mitre,
        "recent_alerts": recent_alerts,
        "recent_incidents": recent_incidents,
        "recent_agent_tasks": recent_agent_tasks,
        "asset_health": asset_health,
    }
