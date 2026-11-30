"""SOC domain schemas."""
from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel


# --------------------------------------------------------------------------
# Asset
# --------------------------------------------------------------------------
class AssetBase(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    hostname: str | None = None
    ip_address: str | None = None
    mac_address: str | None = None
    asset_type: str = "server"
    os: str | None = None
    criticality: str = Field(default="medium", pattern="^(critical|high|medium|low)$")
    status: str = Field(default="active", pattern="^(active|inactive|isolated|decommissioned)$")
    owner: str | None = None
    location: str | None = None
    department: str | None = None
    exposure: str = Field(default="internal", pattern="^(internal|external|dmz|cloud)$")
    tags: list[str] = Field(default_factory=list)
    services: list[dict] = Field(default_factory=list)
    attributes: dict = Field(default_factory=dict)
    organization_id: uuid.UUID | None = None


class AssetCreate(AssetBase):
    pass


class AssetUpdate(BaseModel):
    name: str | None = None
    hostname: str | None = None
    ip_address: str | None = None
    mac_address: str | None = None
    asset_type: str | None = None
    os: str | None = None
    criticality: str | None = None
    status: str | None = None
    owner: str | None = None
    location: str | None = None
    department: str | None = None
    exposure: str | None = None
    tags: list[str] | None = None
    services: list[dict] | None = None
    attributes: dict | None = None


class AssetRead(ORMModel):
    id: uuid.UUID
    name: str
    hostname: str | None
    ip_address: str | None
    mac_address: str | None
    asset_type: str
    os: str | None
    criticality: str
    status: str
    owner: str | None
    location: str | None
    department: str | None
    exposure: str
    tags: list
    services: list
    attributes: dict
    last_seen_at: datetime | None
    organization_id: uuid.UUID | None
    created_at: datetime
    updated_at: datetime
    vulnerability_count: int = 0


class AssetHistoryRead(ORMModel):
    id: uuid.UUID
    created_at: datetime
    change_type: str
    summary: str
    detail: dict
    actor: str | None


# --------------------------------------------------------------------------
# Vulnerability
# --------------------------------------------------------------------------
class VulnerabilityBase(BaseModel):
    cve_id: str | None = None
    title: str = Field(min_length=2, max_length=255)
    description: str | None = None
    severity: str = Field(default="medium", pattern="^(critical|high|medium|low|info)$")
    cvss_score: float | None = Field(default=None, ge=0, le=10)
    cvss_vector: str | None = None
    status: str = "open"
    category: str | None = None
    remediation: str | None = None
    references: list[str] = Field(default_factory=list)
    published_at: datetime | None = None
    due_at: datetime | None = None
    exploit_available: bool = False
    source: str = "manual"


class VulnerabilityCreate(VulnerabilityBase):
    asset_ids: list[uuid.UUID] = Field(default_factory=list)


class VulnerabilityUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    severity: str | None = None
    cvss_score: float | None = None
    status: str | None = None
    category: str | None = None
    remediation: str | None = None
    due_at: datetime | None = None
    exploit_available: bool | None = None
    asset_ids: list[uuid.UUID] | None = None


class VulnerabilityRead(ORMModel):
    id: uuid.UUID
    cve_id: str | None
    title: str
    description: str | None
    severity: str
    cvss_score: float | None
    cvss_vector: str | None
    status: str
    category: str | None
    remediation: str | None
    references: list
    published_at: datetime | None
    due_at: datetime | None
    exploit_available: bool
    source: str
    created_at: datetime
    updated_at: datetime
    affected_assets: int = 0


# --------------------------------------------------------------------------
# Log source / event
# --------------------------------------------------------------------------
class LogSourceCreate(BaseModel):
    name: str
    kind: str = "syslog"
    parser: str = "generic"
    config: dict = Field(default_factory=dict)


class LogSourceRead(ORMModel):
    id: uuid.UUID
    name: str
    kind: str
    status: str
    events_count: int
    last_event_at: datetime | None
    parser: str
    config: dict


class EventCreate(BaseModel):
    timestamp: datetime | None = None
    source: str = "unknown"
    event_type: str = "generic"
    severity: str = Field(default="info", pattern="^(critical|high|medium|low|info)$")
    message: str = ""
    src_ip: str | None = None
    dst_ip: str | None = None
    src_port: int | None = None
    dst_port: int | None = None
    protocol: str | None = None
    host: str | None = None
    user_name: str | None = None
    action: str | None = None
    outcome: str | None = None
    mitre_tactics: list[str] = Field(default_factory=list)
    raw: dict = Field(default_factory=dict)
    asset_id: uuid.UUID | None = None


class EventRead(ORMModel):
    id: uuid.UUID
    timestamp: datetime
    ingested_at: datetime
    source: str
    event_type: str
    severity: str
    message: str
    src_ip: str | None
    dst_ip: str | None
    src_port: int | None
    dst_port: int | None
    protocol: str | None
    host: str | None
    user_name: str | None
    action: str | None
    outcome: str | None
    mitre_tactics: list
    asset_id: uuid.UUID | None


class IngestBatch(BaseModel):
    events: list[EventCreate] = Field(min_length=1, max_length=500)
    source: str | None = None


class IngestResult(BaseModel):
    accepted: int
    alerts_created: int
    duplicates: int = 0


# --------------------------------------------------------------------------
# Alert
# --------------------------------------------------------------------------
class AlertUpdate(BaseModel):
    status: str | None = Field(default=None, pattern="^(open|acknowledged|investigating|closed|false_positive)$")
    assignee_id: uuid.UUID | None = None
    severity: str | None = None
    description: str | None = None


class AlertRead(ORMModel):
    id: uuid.UUID
    title: str
    description: str | None
    severity: str
    status: str
    source: str
    rule_name: str | None
    asset_id: uuid.UUID | None
    assignee_id: uuid.UUID | None
    incident_id: uuid.UUID | None
    mitre_tactics: list
    mitre_techniques: list
    entities: dict
    event_ids: list
    confidence: int
    risk_score: float
    acknowledged_at: datetime | None
    closed_at: datetime | None
    created_at: datetime
    updated_at: datetime


class AlertCreate(BaseModel):
    title: str
    description: str | None = None
    severity: str = "medium"
    source: str = "manual"
    asset_id: uuid.UUID | None = None
    mitre_tactics: list[str] = Field(default_factory=list)
    entities: dict = Field(default_factory=dict)


# --------------------------------------------------------------------------
# Incident
# --------------------------------------------------------------------------
class IncidentCreate(BaseModel):
    title: str = Field(min_length=3, max_length=255)
    description: str | None = None
    severity: str = Field(default="medium", pattern="^(critical|high|medium|low)$")
    priority: str = Field(default="P3", pattern="^P[1-4]$")
    category: str = "other"
    asset_id: uuid.UUID | None = None
    assignee_id: uuid.UUID | None = None
    mitre_tactics: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    impact: str | None = None
    detected_at: datetime | None = None
    alert_ids: list[uuid.UUID] = Field(default_factory=list)


class IncidentUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    severity: str | None = None
    priority: str | None = None
    status: str | None = None
    category: str | None = None
    assignee_id: uuid.UUID | None = None
    impact: str | None = None
    root_cause: str | None = None
    resolution: str | None = None
    tags: list[str] | None = None


class TimelineEntryCreate(BaseModel):
    message: str = Field(min_length=1)
    kind: str = "note"
    detail: dict = Field(default_factory=dict)


class TimelineEntryRead(ORMModel):
    id: uuid.UUID
    created_at: datetime
    kind: str
    message: str
    actor: str | None
    detail: dict


class IncidentRead(ORMModel):
    id: uuid.UUID
    reference: str
    title: str
    description: str | None
    severity: str
    priority: str
    status: str
    category: str
    assignee_id: uuid.UUID | None
    reporter: str | None
    asset_id: uuid.UUID | None
    mitre_tactics: list
    tags: list
    impact: str | None
    root_cause: str | None
    resolution: str | None
    detected_at: datetime | None
    contained_at: datetime | None
    resolved_at: datetime | None
    closed_at: datetime | None
    sla_due_at: datetime | None
    created_at: datetime
    updated_at: datetime


class IncidentDetail(IncidentRead):
    timeline: list[TimelineEntryRead] = Field(default_factory=list)
    evidence: list["EvidenceRead"] = Field(default_factory=list)


# --------------------------------------------------------------------------
# Evidence
# --------------------------------------------------------------------------
class EvidenceCreate(BaseModel):
    incident_id: uuid.UUID | None = None
    name: str
    kind: str = "file"
    description: str | None = None
    sha256: str | None = None
    size_bytes: int = 0
    collected_by: str | None = None


class EvidenceRead(ORMModel):
    id: uuid.UUID
    incident_id: uuid.UUID | None
    name: str
    kind: str
    description: str | None
    sha256: str | None
    size_bytes: int
    collected_by: str | None
    collected_at: datetime | None
    chain_of_custody: list
    integrity_verified: bool
    created_at: datetime


# --------------------------------------------------------------------------
# Threat intelligence
# --------------------------------------------------------------------------
class IndicatorBase(BaseModel):
    indicator_type: str = Field(pattern="^(ip|domain|url|md5|sha1|sha256|email|filename|registry)$")
    value: str = Field(min_length=2, max_length=512)
    confidence: int = Field(default=50, ge=0, le=100)
    severity: str = Field(default="medium", pattern="^(critical|high|medium|low|info)$")
    source: str = "manual"
    description: str | None = None
    tags: list[str] = Field(default_factory=list)
    tlp: str = Field(default="amber", pattern="^(white|green|amber|red)$")
    status: str = "active"
    first_seen: datetime | None = None
    last_seen: datetime | None = None
    kill_chain: str | None = None
    actor: str | None = None
    campaign: str | None = None


class IndicatorCreate(IndicatorBase):
    pass


class IndicatorUpdate(BaseModel):
    confidence: int | None = None
    severity: str | None = None
    description: str | None = None
    tags: list[str] | None = None
    status: str | None = None
    last_seen: datetime | None = None
    actor: str | None = None
    campaign: str | None = None


class IndicatorRead(ORMModel):
    id: uuid.UUID
    indicator_type: str
    value: str
    confidence: int
    severity: str
    source: str
    description: str | None
    tags: list
    tlp: str
    status: str
    first_seen: datetime | None
    last_seen: datetime | None
    kill_chain: str | None
    actor: str | None
    campaign: str | None
    enrichment: dict
    created_at: datetime
    updated_at: datetime


# --------------------------------------------------------------------------
# Detection rules / hunts
# --------------------------------------------------------------------------
class DetectionRuleCreate(BaseModel):
    name: str
    description: str | None = None
    severity: str = "medium"
    language: str = "simple"
    logic: dict = Field(default_factory=dict)
    sigma_yaml: str | None = None
    mitre_tactics: list[str] = Field(default_factory=list)
    mitre_techniques: list[str] = Field(default_factory=list)
    enabled: bool = True
    author: str | None = None


class DetectionRuleUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    severity: str | None = None
    logic: dict | None = None
    sigma_yaml: str | None = None
    mitre_tactics: list[str] | None = None
    mitre_techniques: list[str] | None = None
    enabled: bool | None = None


class DetectionRuleRead(ORMModel):
    id: uuid.UUID
    name: str
    description: str | None
    severity: str
    language: str
    logic: dict
    sigma_yaml: str | None
    mitre_tactics: list
    mitre_techniques: list
    enabled: bool
    matches_count: int
    last_run_at: datetime | None
    last_match_at: datetime | None
    author: str | None
    created_at: datetime
    updated_at: datetime


class HuntRequest(BaseModel):
    query: str = Field(min_length=1, max_length=2000)
    limit: int = Field(default=200, ge=1, le=1000)
    save_as: str | None = None
    description: str | None = None


class HuntResult(BaseModel):
    matched: int
    events: list[EventRead]
    query: str
    duration_ms: int


class HuntQueryRead(ORMModel):
    id: uuid.UUID
    name: str
    description: str | None
    query: str
    result_count: int
    last_run_at: datetime | None
    created_by: str | None
    created_at: datetime


IncidentDetail.model_rebuild()
