"""Automation, approval, agent, integration and reporting models."""
from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.base import TimestampMixin, UUIDPrimaryKey
from app.models.identity import JSONType


class Playbook(UUIDPrimaryKey, TimestampMixin, Base):
    __tablename__ = "playbooks"

    name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(60), default="general", nullable=False)
    trigger: Mapped[str] = mapped_column(String(80), default="manual", nullable=False)
    steps: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    requires_approval: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    owner: Mapped[str | None] = mapped_column(String(160))

    runs: Mapped[list["PlaybookRun"]] = relationship(
        back_populates="playbook", cascade="all, delete-orphan"
    )


class PlaybookRun(UUIDPrimaryKey, Base):
    __tablename__ = "playbook_runs"

    playbook_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("playbooks.id", ondelete="CASCADE"), index=True, nullable=False
    )
    status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)
    triggered_by: Mapped[str | None] = mapped_column(String(160))
    context: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    steps_log: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    error: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    playbook: Mapped[Playbook] = relationship(back_populates="runs")


class ApprovalRequest(UUIDPrimaryKey, Base):
    __tablename__ = "approval_requests"
    __table_args__ = (Index("ix_approvals_status", "status"),)

    action: Mapped[str] = mapped_column(String(80), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    resource_type: Mapped[str] = mapped_column(String(60), default="", nullable=False)
    resource_id: Mapped[str | None] = mapped_column(String(80))
    reason: Mapped[str | None] = mapped_column(Text)
    payload: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)
    risk_level: Mapped[str] = mapped_column(String(16), default="high", nullable=False)
    requested_by: Mapped[str | None] = mapped_column(String(160))
    requested_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL")
    )
    decided_by: Mapped[str | None] = mapped_column(String(160))
    decided_by_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL")
    )
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    decision_note: Mapped[str | None] = mapped_column(Text)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class AgentDefinition(UUIDPrimaryKey, TimestampMixin, Base):
    __tablename__ = "agent_definitions"

    key: Mapped[str] = mapped_column(String(60), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    role: Mapped[str] = mapped_column(String(60), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    system_prompt: Mapped[str] = mapped_column(Text, default="", nullable=False)
    allowed_tools: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    input_schema: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    output_schema: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    max_runtime_seconds: Mapped[int] = mapped_column(Integer, default=60, nullable=False)
    max_tokens: Mapped[int] = mapped_column(Integer, default=1200, nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    requires_approval_for_actions: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    color: Mapped[str] = mapped_column(String(16), default="#d4a017", nullable=False)


class AgentTask(UUIDPrimaryKey, Base):
    __tablename__ = "agent_tasks"
    __table_args__ = (Index("ix_agent_tasks_created_at", "created_at"),)

    agent_key: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    task_type: Mapped[str] = mapped_column(String(80), default="analyze", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="queued", nullable=False)
    input_payload: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    output: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    summary: Mapped[str | None] = mapped_column(Text)
    confidence: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    evidence: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    findings: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    recommendations: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    provider: Mapped[str] = mapped_column(String(40), default="rules", nullable=False)
    tokens_used: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    duration_ms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    requested_by: Mapped[str | None] = mapped_column(String(160))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    error: Mapped[str | None] = mapped_column(Text)


class Integration(UUIDPrimaryKey, TimestampMixin, Base):
    __tablename__ = "integrations"

    key: Mapped[str] = mapped_column(String(60), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    kind: Mapped[str] = mapped_column(String(60), default="siem", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="not_configured", nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    base_url: Mapped[str | None] = mapped_column(String(500))
    auth_type: Mapped[str] = mapped_column(String(40), default="none", nullable=False)
    config: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    capabilities: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    last_check_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_error: Mapped[str | None] = mapped_column(Text)
    latency_ms: Mapped[int | None] = mapped_column(Integer)
    docs_url: Mapped[str | None] = mapped_column(String(500))
    description: Mapped[str | None] = mapped_column(Text)


class Report(UUIDPrimaryKey, Base):
    __tablename__ = "reports"

    kind: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    format: Mapped[str] = mapped_column(String(8), default="pdf", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="completed", nullable=False)
    params: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    summary: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    file_path: Mapped[str | None] = mapped_column(String(500))
    size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    generated_by: Mapped[str | None] = mapped_column(String(160))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
