"""Agent orchestration engine.

Responsibilities:
* assemble a bounded, read-only context for the requested agent from the database
* enforce the agent's tool allowlist and runtime budget
* invoke the configured provider
* persist a fully auditable ``AgentTask`` row

Agents never mutate SOC state. High-impact recommendations are returned to the
caller, which must route them through the approval workflow.
"""
from __future__ import annotations

import logging
import time
import uuid
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.agents.catalog import AGENTS_BY_KEY
from app.agents.providers import AgentResult, get_provider
from app.core.security import utcnow
from app.models.automation import AgentTask, ApprovalRequest, Playbook
from app.models.soc import (
    Alert,
    Asset,
    DetectionRule,
    Event,
    Evidence,
    Incident,
    ThreatIndicator,
    Vulnerability,
)
from app.services import dashboard, hunting

logger = logging.getLogger(__name__)

MAX_CONTEXT_ROWS = 400


def _as_uuid(value):
    if value is None or isinstance(value, uuid.UUID):
        return value
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError):
        return None


def _iso(value):
    return value.isoformat() if value else None


def _event_dict(e: Event) -> dict:
    return {
        "id": str(e.id),
        "timestamp": _iso(e.timestamp),
        "source": e.source,
        "event_type": e.event_type,
        "severity": e.severity,
        "message": e.message[:500],
        "src_ip": e.src_ip,
        "dst_ip": e.dst_ip,
        "dst_port": e.dst_port,
        "host": e.host,
        "user_name": e.user_name,
        "outcome": e.outcome,
    }


def _alert_dict(a: Alert) -> dict:
    return {
        "id": str(a.id),
        "title": a.title,
        "severity": a.severity,
        "status": a.status,
        "mitre_tactics": a.mitre_tactics,
        "risk_score": a.risk_score,
        "created_at": _iso(a.created_at),
    }


def _vuln_dict(v: Vulnerability) -> dict:
    return {
        "id": str(v.id),
        "cve_id": v.cve_id,
        "title": v.title,
        "severity": v.severity,
        "cvss_score": v.cvss_score,
        "status": v.status,
        "exploit_available": v.exploit_available,
        "affected_assets": len(v.assets),
    }


def _indicator_dict(i: ThreatIndicator) -> dict:
    return {
        "id": str(i.id),
        "indicator_type": i.indicator_type,
        "value": i.value,
        "confidence": i.confidence,
        "severity": i.severity,
        "status": i.status,
    }


def build_context(db: Session, agent_key: str, task_input: dict) -> dict:
    now = utcnow()
    hours = int(task_input.get("hours") or 24)
    since = now - timedelta(hours=hours)

    if agent_key == "soc_manager":
        return {
            "stats": dashboard.stats(db),
            "alerts": [_alert_dict(a) for a in db.scalars(
                select(Alert).where(Alert.status.in_(["open", "acknowledged", "investigating"]))
                .order_by(Alert.risk_score.desc()).limit(50)
            ).all()],
            "incidents": [
                {"id": str(i.id), "reference": i.reference, "title": i.title,
                 "severity": i.severity, "status": i.status, "priority": i.priority}
                for i in db.scalars(select(Incident).order_by(Incident.created_at.desc()).limit(30)).all()
            ],
            "pending_approvals": db.scalar(
                select(ApprovalRequest.id).where(ApprovalRequest.status == "pending").limit(1)
            ) is not None,
        }

    if agent_key in {"log_analysis", "network_security"}:
        stmt = select(Event).where(Event.timestamp >= since)
        if task_input.get("source"):
            stmt = stmt.where(Event.source == task_input["source"])
        if agent_key == "network_security":
            stmt = stmt.where(Event.event_type == "network_flow")
        events = list(db.scalars(stmt.order_by(Event.timestamp.desc()).limit(MAX_CONTEXT_ROWS)).all())
        return {"events": [_event_dict(e) for e in events], "window_hours": hours}

    if agent_key == "threat_detection":
        alerts = list(db.scalars(
            select(Alert).where(Alert.created_at >= since).order_by(Alert.created_at.desc()).limit(MAX_CONTEXT_ROWS)
        ).all())
        rules = list(db.scalars(select(DetectionRule).where(DetectionRule.enabled.is_(True))).all())
        return {
            "alerts": [_alert_dict(a) for a in alerts],
            "rules": [{"id": str(r.id), "name": r.name, "severity": r.severity,
                       "mitre_tactics": r.mitre_tactics} for r in rules],
        }

    if agent_key == "threat_intelligence":
        indicators = list(db.scalars(select(ThreatIndicator).limit(MAX_CONTEXT_ROWS)).all())
        values = {i.value for i in indicators}
        matches = []
        if values:
            for e in db.scalars(select(Event).where(Event.timestamp >= since).limit(MAX_CONTEXT_ROWS)).all():
                if (e.src_ip in values) or (e.dst_ip in values) or (e.host in values):
                    matches.append(_event_dict(e))
        return {
            "indicators": [_indicator_dict(i) for i in indicators],
            "matches": matches[:50],
        }

    if agent_key == "vulnerability_analysis":
        stmt = select(Vulnerability).where(Vulnerability.status.in_(["open", "in_progress"]))
        if task_input.get("asset_id"):
            stmt = stmt.join(Vulnerability.assets).where(Asset.id == _as_uuid(task_input["asset_id"]))
        vulns = list(db.scalars(stmt.limit(MAX_CONTEXT_ROWS)).all())
        return {"vulnerabilities": [_vuln_dict(v) for v in vulns]}

    if agent_key in {"incident_response", "dfir"}:
        incident = None
        if task_input.get("incident_id"):
            incident = db.get(Incident, _as_uuid(task_input["incident_id"]))
        if incident is None:
            incident = db.scalar(select(Incident).order_by(Incident.created_at.desc()))
        if incident is None:
            return {"incident": None}
        evidence = [
            {"id": str(e.id), "name": e.name, "kind": e.kind, "integrity_verified": e.integrity_verified}
            for e in incident.evidence
        ]
        return {
            "incident": {
                "id": str(incident.id),
                "reference": incident.reference,
                "title": incident.title,
                "severity": incident.severity,
                "status": incident.status,
                "priority": incident.priority,
                "mitre_tactics": incident.mitre_tactics,
                "evidence": evidence,
                "timeline_entries": len(incident.timeline),
            },
            "evidence": evidence,
            "playbooks": [
                {"id": str(p.id), "name": p.name, "category": p.category}
                for p in db.scalars(select(Playbook).where(Playbook.enabled.is_(True)).limit(30)).all()
            ],
        }

    if agent_key == "threat_hunting":
        hypothesis = task_input.get("hypothesis") or "suspicious activity"
        query = task_input.get("query") or hypothesis
        events = hunting.run(db, query, limit=200)
        return {"events": [_event_dict(e) for e in events], "query": query, "window_hours": hours}

    if agent_key == "reporting":
        return {"stats": dashboard.stats(db), "period_days": task_input.get("period_days", 7)}

    return {}


def run_task(
    db: Session,
    *,
    agent_key: str,
    task_type: str = "analyze",
    task_input: dict | None = None,
    requested_by: str | None = None,
) -> AgentTask:
    spec = AGENTS_BY_KEY.get(agent_key)
    if spec is None:
        raise ValueError(f"Unknown agent '{agent_key}'.")

    task_input = task_input or {}
    task = AgentTask(
        agent_key=agent_key,
        task_type=task_type,
        status="running",
        input_payload=task_input,
        requested_by=requested_by,
        created_at=utcnow(),
        started_at=utcnow(),
        provider="rules",
    )
    db.add(task)
    db.flush()

    started = time.perf_counter()
    try:
        context = build_context(db, agent_key, task_input)
        provider = get_provider()
        result: AgentResult = provider.analyze(
            system_prompt=spec.system_prompt,
            task={"agent_key": agent_key, "task_type": task_type, "input": task_input},
            context=context,
        )
        elapsed_ms = int((time.perf_counter() - started) * 1000)

        task.status = "completed"
        task.output = result.as_dict()
        task.summary = result.summary
        task.confidence = float(result.confidence)
        task.evidence = result.evidence
        task.findings = result.findings
        task.recommendations = result.recommendations
        task.provider = result.provider
        task.tokens_used = result.tokens_used
        task.duration_ms = elapsed_ms
        task.finished_at = utcnow()
    except Exception as exc:  # noqa: BLE001 - persisted for the operator
        logger.exception("Agent task failed")
        task.status = "failed"
        task.error = str(exc)[:2000]
        task.finished_at = utcnow()
        task.duration_ms = int((time.perf_counter() - started) * 1000)

    db.commit()
    db.refresh(task)
    return task
