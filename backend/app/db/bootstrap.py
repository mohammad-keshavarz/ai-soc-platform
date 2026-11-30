"""Schema bootstrap and idempotent system seeding.

``ensure_schema`` is used in development so a fresh checkout runs immediately.
Production deployments use Alembic instead (see ``backend/migrations``).
"""
from __future__ import annotations

import logging

from sqlalchemy import inspect, select
from sqlalchemy.orm import Session

from app.agents.catalog import AGENTS
from app.core.config import settings
from app.core.permissions import ALL_PERMISSIONS, ROLE_DESCRIPTIONS, ROLE_MATRIX
from app.core.security import hash_password, utcnow
from app.db.session import Base, engine
from app.models.automation import AgentDefinition, Integration, Playbook
from app.models.identity import Organization, Permission, Role, User
from app.models.soc import DetectionRule
from app.services.detection import BUILTIN_RULES

logger = logging.getLogger(__name__)


def ensure_schema() -> None:
    inspector = inspect(engine)
    existing = set(inspector.get_table_names())
    if "users" in existing:
        return
    logger.info("Creating database schema")
    Base.metadata.create_all(engine)


INTEGRATION_CATALOG = [
    ("wazuh", "Wazuh", "siem", "Open-source XDR/SIEM platform for log analysis and host intrusion detection.", "https://documentation.wazuh.com/current/user-manual/api/"),
    ("opensearch", "OpenSearch", "search", "Distributed search and analytics engine used for large-scale log indexing.", "https://opensearch.org/docs/latest/api-reference/"),
    ("thehive", "TheHive", "case-management", "Security incident response platform for case management.", "https://docs.strangebee.com/thehive/api-docs/"),
    ("cortex", "Cortex", "analysis", "Observable analysis and response engine.", "https://docs.strangebee.com/cortex/api/"),
    ("misp", "MISP", "threat-intel", "Open-source threat intelligence sharing platform.", "https://www.misp-project.org/openapi/"),
    ("opencti", "OpenCTI", "threat-intel", "Cyber threat intelligence knowledge base.", "https://docs.opencti.io/latest/reference/api/"),
    ("suricata", "Suricata", "network-ids", "High-performance network IDS/IPS/NSM engine.", "https://docs.suricata.io/en/latest/"),
    ("zeek", "Zeek", "network-ids", "Network security monitor producing rich connection logs.", "https://docs.zeek.org/en/current/"),
    ("yara", "YARA", "malware", "Pattern matching for malware identification.", "https://yara.readthedocs.io/en/stable/"),
    ("sigma", "Sigma", "detection", "Generic signature format for SIEM systems.", "https://sigmahq.io/docs/"),
    ("velociraptor", "Velociraptor", "dfir", "Endpoint visibility and digital forensics.", "https://docs.velociraptor.app/"),
    ("greenbone", "Greenbone / OpenVAS", "vulnerability", "Vulnerability scanning and management.", "https://greenbone.github.io/docs/latest/"),
    ("nmap", "Nmap", "discovery", "Network discovery and security auditing.", "https://nmap.org/book/man.html"),
    ("shuffle", "Shuffle SOAR", "soar", "Open-source security orchestration and automation.", "https://shuffler.io/docs/"),
    ("mitre-attack", "MITRE ATT&CK", "knowledge", "Adversary tactics and techniques knowledge base.", "https://attack.mitre.org/resources/"),
    ("dfir-iris", "DFIR-IRIS", "dfir", "Incident response investigation platform.", "https://docs.dfir-iris.org/"),
]


PLAYBOOK_SEEDS = [
    {
        "name": "Phishing email triage",
        "description": "Validate a reported phishing message, contain the sender and document the outcome.",
        "category": "phishing",
        "trigger": "alert",
        "steps": [
            {"name": "Log intake", "action": "notify", "params": {"message": "Phishing report received; starting triage."}},
            {"name": "Create case note", "action": "add_timeline", "params": {"message": "Phishing triage playbook started."}},
            {"name": "Block sender IP", "action": "block_ip", "params": {"ip": "203.0.113.10"}, "requires_approval": True},
            {"name": "Close with findings", "action": "add_timeline", "params": {"message": "Sender blocked; user notified."}},
        ],
    },
    {
        "name": "Ransomware containment",
        "description": "Contain a suspected ransomware host and preserve evidence before remediation.",
        "category": "malware",
        "trigger": "alert",
        "steps": [
            {"name": "Preserve evidence", "action": "collect_evidence", "params": {"name": "Memory capture", "kind": "memory"}},
            {"name": "Isolate host", "action": "isolate_host", "params": {}, "requires_approval": True},
            {"name": "Escalate incident", "action": "update_incident", "params": {"status": "contained", "severity": "critical"}},
            {"name": "Notify responders", "action": "notify", "params": {"message": "Host isolated; IR team paged."}},
        ],
    },
    {
        "name": "Brute-force response",
        "description": "Respond to a confirmed authentication brute-force burst.",
        "category": "credential-access",
        "trigger": "alert",
        "steps": [
            {"name": "Block source", "action": "block_ip", "params": {"ip": "198.51.100.23"}, "requires_approval": True},
            {"name": "Disable account", "action": "disable_account", "params": {"account": "unknown"}, "requires_approval": True},
            {"name": "Record outcome", "action": "notify", "params": {"message": "Brute-force response executed."}},
        ],
    },
    {
        "name": "Vulnerability remediation tracking",
        "description": "Open a remediation task and track critical vulnerabilities to closure.",
        "category": "vulnerability",
        "trigger": "manual",
        "steps": [
            {"name": "Summarise exposure", "action": "run_agent", "params": {"agent_key": "vulnerability_analysis"}},
            {"name": "Notify owners", "action": "notify", "params": {"message": "Critical vulnerabilities assigned to asset owners."}},
        ],
    },
]


def seed_system(db: Session) -> None:
    """Idempotently create permissions, roles, the bootstrap admin and catalogs."""
    # Permissions
    existing_perms = {p.code: p for p in db.scalars(select(Permission)).all()}
    for code in ALL_PERMISSIONS:
        if code not in existing_perms:
            perm = Permission(code=code, description=code.replace(":", " ").replace("_", " ").title())
            db.add(perm)
            existing_perms[code] = perm
    db.flush()

    # Roles
    existing_roles = {r.name: r for r in db.scalars(select(Role)).all()}
    for name, codes in ROLE_MATRIX.items():
        role = existing_roles.get(name)
        if role is None:
            role = Role(name=name, description=ROLE_DESCRIPTIONS.get(name, ""), is_system=True)
            db.add(role)
            db.flush()
            existing_roles[name] = role
        role.permissions = [existing_perms[c] for c in codes if c in existing_perms]

    # Organization + admin
    org = db.scalar(select(Organization).where(Organization.slug == "default"))
    if org is None:
        org = Organization(name="Default Organization", slug="default", description="Primary tenant")
        db.add(org)
        db.flush()

    admin = db.scalar(select(User).where(User.email == settings.bootstrap_admin_email.lower()))
    if admin is None:
        admin = User(
            email=settings.bootstrap_admin_email.lower(),
            full_name=settings.bootstrap_admin_name,
            hashed_password=hash_password(settings.bootstrap_admin_password),
            is_active=True,
            is_superuser=True,
            organization_id=org.id,
            roles=[existing_roles["admin"]],
        )
        db.add(admin)
        logger.info("Created bootstrap administrator %s", admin.email)

    # Agents
    existing_agents = {a.key for a in db.scalars(select(AgentDefinition)).all()}
    for spec in AGENTS:
        if spec.key not in existing_agents:
            db.add(AgentDefinition(**spec.to_model_kwargs()))

    # Integrations
    existing_integrations = {i.key for i in db.scalars(select(Integration)).all()}
    for key, name, kind, description, docs in INTEGRATION_CATALOG:
        if key not in existing_integrations:
            db.add(
                Integration(
                    key=key, name=name, kind=kind, description=description,
                    docs_url=docs, status="not_configured", enabled=False,
                    capabilities=[],
                )
            )

    # Detection rules
    existing_rules = {r.name for r in db.scalars(select(DetectionRule)).all()}
    for rule in BUILTIN_RULES:
        if rule["name"] not in existing_rules:
            db.add(
                DetectionRule(
                    name=rule["name"],
                    description=rule["description"],
                    severity=rule["severity"],
                    language="simple",
                    logic=rule["logic"],
                    mitre_tactics=rule["mitre_tactics"],
                    mitre_techniques=rule["mitre_techniques"],
                    enabled=True,
                    author="platform",
                )
            )

    # Playbooks
    existing_playbooks = {p.name for p in db.scalars(select(Playbook)).all()}
    for pb in PLAYBOOK_SEEDS:
        if pb["name"] not in existing_playbooks:
            db.add(Playbook(**pb))

    db.commit()


def bootstrap() -> None:
    ensure_schema()
    from app.db.session import SessionLocal

    with SessionLocal() as db:
        seed_system(db)
    logger.info("System seed complete at %s", utcnow().isoformat())
