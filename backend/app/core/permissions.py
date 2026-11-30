"""Role-based access control catalogue.

Permissions are string codes of the form ``<domain>:<action>``. Routes declare the
permission they require; the dependency layer resolves it against the caller's roles.
"""
from __future__ import annotations

from enum import StrEnum


class Permission(StrEnum):
    # platform
    DASHBOARD_VIEW = "dashboard:view"
    SETTINGS_VIEW = "settings:view"
    SETTINGS_MANAGE = "settings:manage"
    AUDIT_VIEW = "audit:view"
    # identity
    USER_VIEW = "user:view"
    USER_MANAGE = "user:manage"
    ROLE_VIEW = "role:view"
    ROLE_MANAGE = "role:manage"
    ORG_VIEW = "org:view"
    ORG_MANAGE = "org:manage"
    # assets
    ASSET_VIEW = "asset:view"
    ASSET_MANAGE = "asset:manage"
    ASSET_DISCOVER = "asset:discover"
    # vulnerabilities
    VULN_VIEW = "vuln:view"
    VULN_MANAGE = "vuln:manage"
    # telemetry
    EVENT_VIEW = "event:view"
    EVENT_INGEST = "event:ingest"
    EVENT_MANAGE = "event:manage"
    # alerts
    ALERT_VIEW = "alert:view"
    ALERT_MANAGE = "alert:manage"
    # incidents
    INCIDENT_VIEW = "incident:view"
    INCIDENT_MANAGE = "incident:manage"
    INCIDENT_RESPOND = "incident:respond"
    # threat intel
    INTEL_VIEW = "intel:view"
    INTEL_MANAGE = "intel:manage"
    # detection
    DETECTION_VIEW = "detection:view"
    DETECTION_MANAGE = "detection:manage"
    HUNT_RUN = "hunt:run"
    # automation
    PLAYBOOK_VIEW = "playbook:view"
    PLAYBOOK_MANAGE = "playbook:manage"
    PLAYBOOK_RUN = "playbook:run"
    APPROVAL_VIEW = "approval:view"
    APPROVAL_DECIDE = "approval:decide"
    # agents
    AGENT_VIEW = "agent:view"
    AGENT_RUN = "agent:run"
    AGENT_MANAGE = "agent:manage"
    # integrations
    INTEGRATION_VIEW = "integration:view"
    INTEGRATION_MANAGE = "integration:manage"
    # reporting
    REPORT_VIEW = "report:view"
    REPORT_GENERATE = "report:generate"


ALL_PERMISSIONS: tuple[str, ...] = tuple(p.value for p in Permission)


# Role -> permission matrix. ``admin`` implicitly holds every permission.
ROLE_MATRIX: dict[str, list[str]] = {
    "admin": list(ALL_PERMISSIONS),
    "soc_manager": [
        Permission.DASHBOARD_VIEW,
        Permission.SETTINGS_VIEW,
        Permission.AUDIT_VIEW,
        Permission.USER_VIEW,
        Permission.ROLE_VIEW,
        Permission.ORG_VIEW,
        Permission.ASSET_VIEW,
        Permission.ASSET_MANAGE,
        Permission.ASSET_DISCOVER,
        Permission.VULN_VIEW,
        Permission.VULN_MANAGE,
        Permission.EVENT_VIEW,
        Permission.EVENT_INGEST,
        Permission.ALERT_VIEW,
        Permission.ALERT_MANAGE,
        Permission.INCIDENT_VIEW,
        Permission.INCIDENT_MANAGE,
        Permission.INCIDENT_RESPOND,
        Permission.INTEL_VIEW,
        Permission.INTEL_MANAGE,
        Permission.DETECTION_VIEW,
        Permission.DETECTION_MANAGE,
        Permission.HUNT_RUN,
        Permission.PLAYBOOK_VIEW,
        Permission.PLAYBOOK_MANAGE,
        Permission.PLAYBOOK_RUN,
        Permission.APPROVAL_VIEW,
        Permission.APPROVAL_DECIDE,
        Permission.AGENT_VIEW,
        Permission.AGENT_RUN,
        Permission.AGENT_MANAGE,
        Permission.INTEGRATION_VIEW,
        Permission.REPORT_VIEW,
        Permission.REPORT_GENERATE,
    ],
    "analyst": [
        Permission.DASHBOARD_VIEW,
        Permission.ASSET_VIEW,
        Permission.VULN_VIEW,
        Permission.EVENT_VIEW,
        Permission.EVENT_INGEST,
        Permission.ALERT_VIEW,
        Permission.ALERT_MANAGE,
        Permission.INCIDENT_VIEW,
        Permission.INCIDENT_MANAGE,
        Permission.INTEL_VIEW,
        Permission.DETECTION_VIEW,
        Permission.HUNT_RUN,
        Permission.PLAYBOOK_VIEW,
        Permission.APPROVAL_VIEW,
        Permission.AGENT_VIEW,
        Permission.AGENT_RUN,
        Permission.INTEGRATION_VIEW,
        Permission.REPORT_VIEW,
        Permission.REPORT_GENERATE,
    ],
    "responder": [
        Permission.DASHBOARD_VIEW,
        Permission.ASSET_VIEW,
        Permission.EVENT_VIEW,
        Permission.ALERT_VIEW,
        Permission.ALERT_MANAGE,
        Permission.INCIDENT_VIEW,
        Permission.INCIDENT_MANAGE,
        Permission.INCIDENT_RESPOND,
        Permission.INTEL_VIEW,
        Permission.PLAYBOOK_VIEW,
        Permission.PLAYBOOK_RUN,
        Permission.APPROVAL_VIEW,
        Permission.AGENT_VIEW,
        Permission.AGENT_RUN,
        Permission.REPORT_VIEW,
    ],
    "viewer": [
        Permission.DASHBOARD_VIEW,
        Permission.ASSET_VIEW,
        Permission.VULN_VIEW,
        Permission.EVENT_VIEW,
        Permission.ALERT_VIEW,
        Permission.INCIDENT_VIEW,
        Permission.INTEL_VIEW,
        Permission.DETECTION_VIEW,
        Permission.PLAYBOOK_VIEW,
        Permission.AGENT_VIEW,
        Permission.INTEGRATION_VIEW,
        Permission.REPORT_VIEW,
    ],
}

ROLE_DESCRIPTIONS: dict[str, str] = {
    "admin": "Full platform control, including users, roles and settings.",
    "soc_manager": "Owns SOC operations, approvals and reporting.",
    "analyst": "Triages alerts, investigates incidents, runs hunts.",
    "responder": "Executes approved response actions and playbooks.",
    "viewer": "Read-only access to SOC data.",
}

# Actions that always require an explicit human approval before execution.
HIGH_IMPACT_ACTIONS: frozenset[str] = frozenset(
    {
        "asset.isolate",
        "asset.delete",
        "network.block_ip",
        "identity.disable_account",
        "evidence.delete",
        "policy.change",
        "firewall.modify",
        "host.contain",
        "scan.external",
    }
)
