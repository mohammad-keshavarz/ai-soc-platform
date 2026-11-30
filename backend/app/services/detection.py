"""Detection engine.

Rules are stored as data (``DetectionRule.logic``) so analysts can create and tune
them from the GUI. Supported operators are intentionally small and predictable:

    equals, not_equals, contains, not_contains, startswith, endswith,
    in, not_in, gt, gte, lt, lte, exists, regex

A rule may combine conditions with ``match: all|any`` and optionally require a
threshold over a rolling time window, which is what turns repeated low-signal
events into a single high-signal alert.
"""
from __future__ import annotations

import re
from datetime import timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import utcnow
from app.models.soc import Alert, DetectionRule, Event

SEVERITY_WEIGHT = {"critical": 4, "high": 3, "medium": 2, "low": 1, "info": 0}


def _event_value(event: Event, field: str) -> Any:
    if field.startswith("raw."):
        return event.raw.get(field[4:])
    if field.startswith("normalized."):
        return event.normalized.get(field[9:])
    return getattr(event, field, None)


def _compare(actual: Any, op: str, expected: Any) -> bool:
    if op == "exists":
        return actual is not None
    if actual is None:
        return False

    try:
        if op == "equals":
            return str(actual).lower() == str(expected).lower()
        if op == "not_equals":
            return str(actual).lower() != str(expected).lower()
        if op == "contains":
            return str(expected).lower() in str(actual).lower()
        if op == "not_contains":
            return str(expected).lower() not in str(actual).lower()
        if op == "startswith":
            return str(actual).lower().startswith(str(expected).lower())
        if op == "endswith":
            return str(actual).lower().endswith(str(expected).lower())
        if op == "in":
            return str(actual).lower() in {str(v).lower() for v in expected}
        if op == "not_in":
            return str(actual).lower() not in {str(v).lower() for v in expected}
        if op == "gt":
            return float(actual) > float(expected)
        if op == "gte":
            return float(actual) >= float(expected)
        if op == "lt":
            return float(actual) < float(expected)
        if op == "lte":
            return float(actual) <= float(expected)
        if op == "regex":
            return re.search(str(expected), str(actual)) is not None
    except (ValueError, TypeError):
        return False
    return False


def _rule_matches(event: Event, logic: dict) -> bool:
    conditions = logic.get("conditions") or []
    if not conditions:
        return False
    results = [
        _compare(
            _event_value(event, c.get("field", "")),
            c.get("op", "equals"),
            c.get("value"),
        )
        for c in conditions
    ]
    return all(results) if logic.get("match", "all") == "all" else any(results)


def _threshold_ok(db: Session, event: Event, rule: DetectionRule, logic: dict) -> tuple[bool, int]:
    threshold = logic.get("threshold") or {}
    count_needed = int(threshold.get("count") or 0)
    if count_needed <= 0:
        return True, 1

    window = int(threshold.get("window_minutes") or 10)
    # Symmetric window so batched imports (which may not be chronological)
    # still correlate correctly.
    half = timedelta(minutes=window / 2)
    since = event.timestamp - half
    until = event.timestamp + half
    stmt = select(Event).where(Event.timestamp >= since, Event.timestamp <= until)
    candidates = list(db.scalars(stmt).all())
    matched = [e for e in candidates if _rule_matches(e, logic)]
    return len(matched) >= count_needed, len(matched)


def _already_alerted(db: Session, rule: DetectionRule, event: Event, logic: dict) -> bool:
    dedupe = int(logic.get("dedupe_minutes") or 0)
    if dedupe <= 0:
        return False
    since = utcnow() - timedelta(minutes=dedupe)
    stmt = select(Alert).where(
        Alert.rule_id == rule.id,
        Alert.created_at >= since,
        Alert.status.in_(["open", "acknowledged", "investigating"]),
    )
    for alert in db.scalars(stmt).all():
        group_by = logic.get("group_by")
        if not group_by:
            return True
        if str(alert.entities.get(group_by)) == str(_event_value(event, group_by)):
            return True
    return False


def _build_alert(event: Event, rule: DetectionRule, logic: dict, occurrences: int) -> Alert:
    group_by = logic.get("group_by")
    entities: dict[str, Any] = {}
    if group_by:
        entities[group_by] = _event_value(event, group_by)
    for key in ("src_ip", "dst_ip", "host", "user_name"):
        value = getattr(event, key, None)
        if value and key not in entities:
            entities[key] = value

    risk = SEVERITY_WEIGHT.get(rule.severity, 2) * 20
    if logic.get("threshold"):
        risk = min(100, risk + 10 * min(occurrences, 5))

    description = rule.description or f"Detection rule '{rule.name}' matched."
    if logic.get("threshold") and occurrences > 1:
        description += f" Observed {occurrences} matching events within the window."

    return Alert(
        title=f"{rule.name} — {event.host or event.src_ip or 'event'}",
        description=description,
        severity=rule.severity,
        status="open",
        source="detection",
        rule_id=rule.id,
        rule_name=rule.name,
        asset_id=event.asset_id,
        mitre_tactics=list(rule.mitre_tactics or []),
        mitre_techniques=list(rule.mitre_techniques or []),
        entities=entities,
        event_ids=[str(event.id)],
        confidence=80 if logic.get("threshold") else 65,
        risk_score=float(risk),
    )


def evaluate_event(db: Session, event: Event) -> list[Alert]:
    """Evaluate every enabled rule against a freshly ingested event."""
    created: list[Alert] = []
    rules = db.scalars(select(DetectionRule).where(DetectionRule.enabled.is_(True))).all()
    for rule in rules:
        logic = rule.logic or {}
        if not _rule_matches(event, logic):
            continue
        ok, occurrences = _threshold_ok(db, event, rule, logic)
        if not ok:
            continue
        if _already_alerted(db, rule, event, logic):
            continue
        alert = _build_alert(event, rule, logic, occurrences)
        db.add(alert)
        rule.matches_count += 1
        rule.last_match_at = utcnow()
        created.append(alert)
    if created:
        db.flush()
    return created


def run_rules_over_recent(db: Session, hours: int = 24) -> dict:
    """Replay enabled rules over recent events (useful after importing rules)."""
    since = utcnow() - timedelta(hours=hours)
    events = db.scalars(
        select(Event).where(Event.timestamp >= since).order_by(Event.timestamp.asc())
    ).all()
    total_alerts = 0
    for event in events:
        total_alerts += len(evaluate_event(db, event))
    for rule in db.scalars(select(DetectionRule)).all():
        rule.last_run_at = utcnow()
    db.commit()
    return {"events_evaluated": len(events), "alerts_created": total_alerts}


# --------------------------------------------------------------------------
# Built-in rule pack
# --------------------------------------------------------------------------
BUILTIN_RULES: list[dict] = [
    {
        "name": "Brute-force authentication failures",
        "description": "Multiple failed authentications from a single source within 10 minutes.",
        "severity": "high",
        "mitre_tactics": ["Credential Access"],
        "mitre_techniques": ["T1110"],
        "logic": {
            "match": "all",
            "conditions": [
                {"field": "event_type", "op": "in", "value": ["auth_failure", "login_failed"]},
                {"field": "outcome", "op": "equals", "value": "failure"},
            ],
            "threshold": {"count": 5, "window_minutes": 10},
            "group_by": "src_ip",
            "dedupe_minutes": 30,
        },
    },
    {
        "name": "Port scan detected",
        "description": "Many connection attempts across distinct destination ports from one source.",
        "severity": "medium",
        "mitre_tactics": ["Discovery"],
        "mitre_techniques": ["T1046"],
        "logic": {
            "match": "any",
            "conditions": [
                {"field": "event_type", "op": "contains", "value": "scan"},
                {"field": "action", "op": "contains", "value": "scan"},
            ],
            "threshold": {"count": 10, "window_minutes": 5},
            "group_by": "src_ip",
            "dedupe_minutes": 60,
        },
    },
    {
        "name": "Privilege escalation attempt",
        "description": "Sensitive command executed with elevated privileges.",
        "severity": "high",
        "mitre_tactics": ["Privilege Escalation"],
        "mitre_techniques": ["T1548"],
        "logic": {
            "match": "all",
            "conditions": [
                {"field": "event_type", "op": "in", "value": ["process_start", "sudo", "privilege_escalation"]},
                {"field": "message", "op": "regex", "value": "(?i)(sudo|pkexec|setuid|cap_setuid)"},
            ],
            "dedupe_minutes": 20,
        },
    },
    {
        "name": "Malware signature match",
        "description": "Endpoint sensor reported a known malicious file or process.",
        "severity": "critical",
        "mitre_tactics": ["Execution"],
        "mitre_techniques": ["T1204"],
        "logic": {
            "match": "all",
            "conditions": [
                {"field": "event_type", "op": "in", "value": ["malware_detected", "av_detection", "edr_alert"]},
            ],
            "dedupe_minutes": 15,
        },
    },
    {
        "name": "Suspicious outbound data volume",
        "description": "Unusually large outbound transfer that may indicate exfiltration.",
        "severity": "high",
        "mitre_tactics": ["Exfiltration"],
        "mitre_techniques": ["T1041"],
        "logic": {
            "match": "all",
            "conditions": [
                {"field": "event_type", "op": "equals", "value": "network_flow"},
                {"field": "raw.bytes_out", "op": "gt", "value": 50_000_000},
            ],
            "dedupe_minutes": 30,
        },
    },
    {
        "name": "Impossible travel sign-in",
        "description": "Successful authentication from two distant geographies in a short period.",
        "severity": "high",
        "mitre_tactics": ["Initial Access"],
        "mitre_techniques": ["T1078"],
        "logic": {
            "match": "all",
            "conditions": [
                {"field": "event_type", "op": "equals", "value": "impossible_travel"},
            ],
            "dedupe_minutes": 60,
        },
    },
    {
        "name": "PowerShell encoded command",
        "description": "PowerShell invoked with a base64-encoded command block.",
        "severity": "high",
        "mitre_tactics": ["Execution"],
        "mitre_techniques": ["T1059.001"],
        "logic": {
            "match": "all",
            "conditions": [
                {"field": "message", "op": "regex", "value": "(?i)powershell.*(-enc|-encodedcommand)"},
            ],
            "dedupe_minutes": 20,
        },
    },
    {
        "name": "Lateral movement via SMB",
        "description": "Remote service creation or admin share access across hosts.",
        "severity": "high",
        "mitre_tactics": ["Lateral Movement"],
        "mitre_techniques": ["T1021.002"],
        "logic": {
            "match": "all",
            "conditions": [
                {"field": "dst_port", "op": "equals", "value": 445},
                {"field": "outcome", "op": "equals", "value": "success"},
            ],
            "threshold": {"count": 3, "window_minutes": 15},
            "group_by": "src_ip",
            "dedupe_minutes": 45,
        },
    },
]
