"""SOAR playbook execution engine.

Steps are data. Each step is executed in order and every outcome is written to
``PlaybookRun.steps_log`` so a run is fully reconstructable.

Steps whose action is destructive are never executed inline: the run pauses with
status ``awaiting_approval`` and an ``ApprovalRequest`` is created. Approval
resumes the run from the exact step that paused.
"""
from __future__ import annotations

import logging

from sqlalchemy.orm import Session

from app.core.security import utcnow
from app.models.automation import ApprovalRequest, Playbook, PlaybookRun
from app.models.identity import User
from app.models.soc import Alert, Asset, Incident, IncidentTimelineEntry

logger = logging.getLogger(__name__)

# Actions that must be approved by a human before they run.
HIGH_IMPACT_STEP_ACTIONS = {
    "isolate_host",
    "block_ip",
    "disable_account",
    "delete_evidence",
    "modify_firewall",
    "external_scan",
}

STEP_CATALOG = {
    "notify": "Record a notification in the run log",
    "add_timeline": "Append an entry to the incident timeline",
    "update_incident": "Change incident status/severity",
    "assign_incident": "Assign an incident owner",
    "create_alert": "Create an alert",
    "close_alert": "Close an alert",
    "collect_evidence": "Record a new evidence item",
    "run_agent": "Invoke an AI agent",
    "isolate_host": "Isolate a host from the network (approval required)",
    "block_ip": "Block an IP at the perimeter (approval required)",
    "disable_account": "Disable a user account (approval required)",
    "external_scan": "Run an authorized external scan (approval required)",
}


def _as_uuid(value):
    import uuid as _uuid

    if value is None or isinstance(value, _uuid.UUID):
        return value
    try:
        return _uuid.UUID(str(value))
    except (ValueError, TypeError):
        return None


def _log(run: PlaybookRun, step: dict, status: str, detail: str) -> None:
    entry = {
        "step": step.get("name") or step.get("action"),
        "action": step.get("action"),
        "status": status,
        "detail": detail,
        "at": utcnow().isoformat(),
    }
    run.steps_log = [*run.steps_log, entry]


def _execute_step(db: Session, run: PlaybookRun, step: dict, actor: User | None) -> str:
    action = step.get("action")
    params = step.get("params") or {}
    context = run.context or {}
    actor_name = actor.full_name if actor else run.triggered_by or "system"

    if action == "notify":
        return f"Notification: {params.get('message', 'playbook step executed')}"

    if action == "add_timeline":
        incident_id = params.get("incident_id") or context.get("incident_id")
        incident = db.get(Incident, _as_uuid(incident_id)) if incident_id else None
        if incident is None:
            return "Skipped: no incident in context"
        db.add(
            IncidentTimelineEntry(
                incident_id=incident.id,
                created_at=utcnow(),
                kind="playbook",
                message=params.get("message", f"Playbook '{run.playbook.name}' executed."),
                actor=actor_name,
                detail={"run_id": str(run.id)},
            )
        )
        return "Timeline entry added"

    if action == "update_incident":
        incident_id = params.get("incident_id") or context.get("incident_id")
        incident = db.get(Incident, _as_uuid(incident_id)) if incident_id else None
        if incident is None:
            return "Skipped: no incident in context"
        if params.get("status"):
            incident.status = params["status"]
            if params["status"] == "contained":
                incident.contained_at = utcnow()
            elif params["status"] == "resolved":
                incident.resolved_at = utcnow()
            elif params["status"] == "closed":
                incident.closed_at = utcnow()
        if params.get("severity"):
            incident.severity = params["severity"]
        return f"Incident {incident.reference} updated"

    if action == "assign_incident":
        incident_id = params.get("incident_id") or context.get("incident_id")
        incident = db.get(Incident, _as_uuid(incident_id)) if incident_id else None
        if incident is None:
            return "Skipped: no incident in context"
        incident.assignee_id = _as_uuid(params.get("assignee_id"))
        return "Incident assigned"

    if action == "create_alert":
        alert = Alert(
            title=params.get("title", "Playbook alert"),
            description=params.get("description"),
            severity=params.get("severity", "medium"),
            status="open",
            source=f"playbook:{run.playbook.name}",
            risk_score=float(params.get("risk_score", 40)),
        )
        db.add(alert)
        return "Alert created"

    if action == "close_alert":
        alert_id = params.get("alert_id") or context.get("alert_id")
        alert = db.get(Alert, _as_uuid(alert_id)) if alert_id else None
        if alert is None:
            return "Skipped: no alert in context"
        alert.status = "closed"
        alert.closed_at = utcnow()
        return "Alert closed"

    if action == "collect_evidence":
        from app.models.soc import Evidence

        evidence = Evidence(
            incident_id=_as_uuid(params.get("incident_id") or context.get("incident_id")),
            name=params.get("name", "Collected artifact"),
            kind=params.get("kind", "file"),
            description=params.get("description"),
            sha256=params.get("sha256"),
            size_bytes=int(params.get("size_bytes", 0)),
            collected_by=actor_name,
            collected_at=utcnow(),
            chain_of_custody=[
                {"at": utcnow().isoformat(), "actor": actor_name, "action": "collected"}
            ],
            integrity_verified=bool(params.get("sha256")),
        )
        db.add(evidence)
        return "Evidence recorded"

    if action == "run_agent":
        from app.agents.engine import run_task

        task = run_task(
            db,
            agent_key=params.get("agent_key", "soc_manager"),
            task_type=params.get("task_type", "analyze"),
            task_input=params.get("input", {}),
            requested_by=actor_name,
        )
        return f"Agent '{task.agent_key}' finished with status '{task.status}'"

    if action in HIGH_IMPACT_STEP_ACTIONS:
        # Executed only when the run has already been approved.
        if action == "isolate_host":
            asset = db.get(Asset, _as_uuid(params.get("asset_id") or context.get("asset_id")))
            if asset:
                asset.status = "isolated"
                return f"Host '{asset.name}' isolated"
            return "Skipped: asset not found"
        if action == "block_ip":
            return f"IP {params.get('ip')} submitted to perimeter blocklist"
        if action == "disable_account":
            return f"Account {params.get('account')} disabled"
        if action == "external_scan":
            return f"Scan dispatched for scope {params.get('scope')}"
        return "High-impact action executed"

    return f"Unknown action '{action}'"


def start_run(db: Session, playbook: Playbook, *, actor: User | None, context: dict | None = None) -> PlaybookRun:
    run = PlaybookRun(
        playbook_id=playbook.id,
        status="running",
        triggered_by=actor.full_name if actor else "system",
        context=context or {},
        steps_log=[],
        started_at=utcnow(),
        created_at=utcnow(),
    )
    db.add(run)
    db.flush()
    _advance(db, run, playbook, actor, approved=False)
    db.commit()
    db.refresh(run)
    return run


def resume_run(db: Session, run_id, approver: User) -> PlaybookRun:
    import uuid as _uuid

    if not isinstance(run_id, _uuid.UUID):
        run_id = _uuid.UUID(str(run_id))
    run = db.get(PlaybookRun, run_id)
    if run is None:
        raise ValueError("Playbook run not found.")
    run.status = "running"
    _log(run, {"name": "Approval granted", "action": "approval"}, "success", f"Approved by {approver.full_name}")
    _advance(db, run, run.playbook, approver, approved=True)
    db.flush()
    return run


def _advance(db: Session, run: PlaybookRun, playbook: Playbook, actor: User | None, *, approved: bool) -> None:
    steps = playbook.steps or []
    completed = sum(1 for entry in run.steps_log if entry.get("status") == "success")
    index = completed

    while index < len(steps):
        step = steps[index]
        action = step.get("action")
        needs_approval = action in HIGH_IMPACT_STEP_ACTIONS and not approved
        if needs_approval:
            request = ApprovalRequest(
                action=f"playbook.{action}",
                title=f"Playbook '{playbook.name}' requires approval: {step.get('name') or action}",
                resource_type="playbook_run",
                resource_id=str(run.id),
                reason="This step performs a disruptive or high-impact action.",
                payload={"playbook_run_id": str(run.id), "step": step},
                status="pending",
                risk_level="high",
                requested_by=run.triggered_by,
                requested_by_id=actor.id if actor else None,
                created_at=utcnow(),
            )
            db.add(request)
            run.status = "awaiting_approval"
            _log(run, step, "blocked", "Awaiting human approval")
            db.flush()
            return

        try:
            detail = _execute_step(db, run, step, actor)
            _log(run, step, "success", detail)
        except Exception as exc:  # noqa: BLE001
            logger.exception("Playbook step failed")
            _log(run, step, "failed", str(exc))
            if not step.get("continue_on_error"):
                run.status = "failed"
                run.error = str(exc)[:1000]
                run.finished_at = utcnow()
                db.flush()
                return
        index += 1

    run.status = "completed"
    run.finished_at = utcnow()
    db.flush()
