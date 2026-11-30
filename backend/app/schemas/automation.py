"""Automation, agent, integration and reporting schemas."""
from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.common import ORMModel


# --------------------------------------------------------------------------
# Playbooks
# --------------------------------------------------------------------------
class PlaybookStep(BaseModel):
    name: str
    action: str
    params: dict = Field(default_factory=dict)
    requires_approval: bool = False
    continue_on_error: bool = False


class PlaybookCreate(BaseModel):
    name: str
    description: str | None = None
    category: str = "general"
    trigger: str = "manual"
    steps: list[PlaybookStep] = Field(default_factory=list)
    enabled: bool = True
    requires_approval: bool = True
    owner: str | None = None


class PlaybookUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    category: str | None = None
    trigger: str | None = None
    steps: list[PlaybookStep] | None = None
    enabled: bool | None = None
    requires_approval: bool | None = None


class PlaybookRead(ORMModel):
    id: uuid.UUID
    name: str
    description: str | None
    category: str
    trigger: str
    steps: list
    enabled: bool
    requires_approval: bool
    version: int
    owner: str | None
    created_at: datetime
    updated_at: datetime
    run_count: int = 0


class PlaybookRunRead(ORMModel):
    id: uuid.UUID
    playbook_id: uuid.UUID
    status: str
    triggered_by: str | None
    context: dict
    steps_log: list
    started_at: datetime | None
    finished_at: datetime | None
    error: str | None
    created_at: datetime


class PlaybookRunRequest(BaseModel):
    context: dict = Field(default_factory=dict)


# --------------------------------------------------------------------------
# Approvals
# --------------------------------------------------------------------------
class ApprovalCreate(BaseModel):
    action: str
    title: str
    resource_type: str = ""
    resource_id: str | None = None
    reason: str | None = None
    payload: dict = Field(default_factory=dict)
    risk_level: str = Field(default="high", pattern="^(low|medium|high|critical)$")


class ApprovalDecision(BaseModel):
    decision: str = Field(pattern="^(approved|rejected)$")
    note: str | None = None


class ApprovalRead(ORMModel):
    id: uuid.UUID
    action: str
    title: str
    resource_type: str
    resource_id: str | None
    reason: str | None
    payload: dict
    status: str
    risk_level: str
    requested_by: str | None
    decided_by: str | None
    decided_at: datetime | None
    decision_note: str | None
    expires_at: datetime | None
    created_at: datetime


# --------------------------------------------------------------------------
# Agents
# --------------------------------------------------------------------------
class AgentDefinitionRead(ORMModel):
    id: uuid.UUID
    key: str
    name: str
    role: str
    description: str | None
    allowed_tools: list
    input_schema: dict
    output_schema: dict
    max_runtime_seconds: int
    max_tokens: int
    enabled: bool
    requires_approval_for_actions: bool
    color: str


class AgentRunRequest(BaseModel):
    agent_key: str
    task_type: str = "analyze"
    input: dict = Field(default_factory=dict)


class AgentTaskRead(ORMModel):
    id: uuid.UUID
    agent_key: str
    task_type: str
    status: str
    input_payload: dict
    output: dict
    summary: str | None
    confidence: float
    evidence: list
    findings: list
    recommendations: list
    provider: str
    tokens_used: int
    duration_ms: int
    requested_by: str | None
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None
    error: str | None


# --------------------------------------------------------------------------
# Integrations
# --------------------------------------------------------------------------
class IntegrationCreate(BaseModel):
    key: str = Field(pattern=r"^[a-z0-9_-]+$")
    name: str
    kind: str = "siem"
    base_url: str | None = None
    auth_type: str = "none"
    config: dict = Field(default_factory=dict)
    capabilities: list[str] = Field(default_factory=list)
    docs_url: str | None = None
    description: str | None = None


class IntegrationUpdate(BaseModel):
    name: str | None = None
    kind: str | None = None
    base_url: str | None = None
    auth_type: str | None = None
    config: dict | None = None
    capabilities: list[str] | None = None
    enabled: bool | None = None
    description: str | None = None


class IntegrationRead(ORMModel):
    id: uuid.UUID
    key: str
    name: str
    kind: str
    status: str
    enabled: bool
    base_url: str | None
    auth_type: str
    config: dict
    capabilities: list
    last_check_at: datetime | None
    last_error: str | None
    latency_ms: int | None
    docs_url: str | None
    description: str | None


# --------------------------------------------------------------------------
# Reports
# --------------------------------------------------------------------------
class ReportRequest(BaseModel):
    kind: str = Field(
        pattern="^(soc_operations|incident|vulnerability|threat_intel|asset|automation|audit)$"
    )
    format: str = Field(default="pdf", pattern="^(pdf|csv)$")
    title: str | None = None
    params: dict = Field(default_factory=dict)


class ReportRead(ORMModel):
    id: uuid.UUID
    kind: str
    title: str
    format: str
    status: str
    params: dict
    summary: dict
    size_bytes: int
    generated_by: str | None
    created_at: datetime


# --------------------------------------------------------------------------
# Dashboard
# --------------------------------------------------------------------------
class SeverityCount(BaseModel):
    severity: str
    count: int


class DashboardStats(BaseModel):
    assets_total: int
    assets_critical: int
    vulnerabilities_open: int
    vulnerabilities_critical: int
    events_24h: int
    alerts_open: int
    alerts_critical: int
    incidents_open: int
    incidents_p1: int
    indicators_active: int
    rules_enabled: int
    playbooks_enabled: int
    pending_approvals: int
    agent_tasks_24h: int
    mean_time_to_acknowledge_minutes: float | None
    mean_time_to_resolve_hours: float | None


class DashboardOverview(BaseModel):
    stats: DashboardStats
    alerts_by_severity: list[SeverityCount]
    incidents_by_status: list[SeverityCount]
    events_timeline: list[dict]
    alerts_timeline: list[dict]
    top_mitre: list[dict]
    recent_alerts: list[dict]
    recent_incidents: list[dict]
    recent_agent_tasks: list[dict]
    asset_health: list[dict]


class HealthStatus(BaseModel):
    status: str
    version: str
    database: str
    ai_provider: str
    uptime_seconds: float
    components: list[dict]
