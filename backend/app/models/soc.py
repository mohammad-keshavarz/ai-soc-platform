"""Core SOC domain models: assets, vulnerabilities, telemetry, alerts, incidents."""
from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Table,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.base import TimestampMixin, UUIDPrimaryKey
from app.models.identity import JSONType


asset_vulnerabilities = Table(
    "asset_vulnerabilities",
    Base.metadata,
    Column("asset_id", Uuid(as_uuid=True), ForeignKey("assets.id", ondelete="CASCADE"), primary_key=True),
    Column("vulnerability_id", Uuid(as_uuid=True), ForeignKey("vulnerabilities.id", ondelete="CASCADE"), primary_key=True),
    Column("status", String(24), default="open", nullable=False),
    Column("detected_at", DateTime(timezone=True), nullable=True),
    Column("remediated_at", DateTime(timezone=True), nullable=True),
)


class Asset(UUIDPrimaryKey, TimestampMixin, Base):
    __tablename__ = "assets"
    __table_args__ = (
        Index("ix_assets_ip", "ip_address"),
        Index("ix_assets_criticality", "criticality"),
    )

    name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    hostname: Mapped[str | None] = mapped_column(String(255), index=True)
    ip_address: Mapped[str | None] = mapped_column(String(64))
    mac_address: Mapped[str | None] = mapped_column(String(32))
    asset_type: Mapped[str] = mapped_column(String(40), default="server", nullable=False)
    os: Mapped[str | None] = mapped_column(String(120))
    criticality: Mapped[str] = mapped_column(String(16), default="medium", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False)
    owner: Mapped[str | None] = mapped_column(String(160))
    location: Mapped[str | None] = mapped_column(String(160))
    department: Mapped[str | None] = mapped_column(String(120))
    exposure: Mapped[str] = mapped_column(String(16), default="internal", nullable=False)
    tags: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    services: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    attributes: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    organization_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("organizations.id", ondelete="SET NULL"), index=True
    )

    vulnerabilities: Mapped[list["Vulnerability"]] = relationship(
        secondary=asset_vulnerabilities, back_populates="assets", lazy="selectin"
    )
    history: Mapped[list["AssetHistory"]] = relationship(
        back_populates="asset", cascade="all, delete-orphan"
    )


class AssetHistory(UUIDPrimaryKey, Base):
    __tablename__ = "asset_history"

    asset_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("assets.id", ondelete="CASCADE"), index=True, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    change_type: Mapped[str] = mapped_column(String(40), nullable=False)
    summary: Mapped[str] = mapped_column(String(255), nullable=False)
    detail: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    actor: Mapped[str | None] = mapped_column(String(160))

    asset: Mapped[Asset] = relationship(back_populates="history")


class Vulnerability(UUIDPrimaryKey, TimestampMixin, Base):
    __tablename__ = "vulnerabilities"
    __table_args__ = (
        Index("ix_vulns_severity", "severity"),
        Index("ix_vulns_status", "status"),
    )

    cve_id: Mapped[str | None] = mapped_column(String(32), index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    severity: Mapped[str] = mapped_column(String(16), default="medium", nullable=False)
    cvss_score: Mapped[float | None] = mapped_column(Float)
    cvss_vector: Mapped[str | None] = mapped_column(String(128))
    status: Mapped[str] = mapped_column(String(24), default="open", nullable=False)
    category: Mapped[str | None] = mapped_column(String(80))
    remediation: Mapped[str | None] = mapped_column(Text)
    references: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    exploit_available: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    source: Mapped[str] = mapped_column(String(80), default="manual", nullable=False)

    assets: Mapped[list[Asset]] = relationship(
        secondary=asset_vulnerabilities, back_populates="vulnerabilities", lazy="selectin"
    )


class LogSource(UUIDPrimaryKey, TimestampMixin, Base):
    __tablename__ = "log_sources"

    name: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(60), default="syslog", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="healthy", nullable=False)
    events_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_event_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    config: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    parser: Mapped[str] = mapped_column(String(80), default="generic", nullable=False)


class Event(UUIDPrimaryKey, Base):
    __tablename__ = "events"
    __table_args__ = (
        Index("ix_events_timestamp", "timestamp"),
        Index("ix_events_severity", "severity"),
        Index("ix_events_src_ip", "src_ip"),
    )

    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    source: Mapped[str] = mapped_column(String(120), default="unknown", nullable=False, index=True)
    event_type: Mapped[str] = mapped_column(String(120), default="generic", nullable=False)
    severity: Mapped[str] = mapped_column(String(16), default="info", nullable=False)
    message: Mapped[str] = mapped_column(Text, default="", nullable=False)
    src_ip: Mapped[str | None] = mapped_column(String(64))
    dst_ip: Mapped[str | None] = mapped_column(String(64))
    src_port: Mapped[int | None] = mapped_column(Integer)
    dst_port: Mapped[int | None] = mapped_column(Integer)
    protocol: Mapped[str | None] = mapped_column(String(16))
    host: Mapped[str | None] = mapped_column(String(255))
    user_name: Mapped[str | None] = mapped_column(String(160))
    action: Mapped[str | None] = mapped_column(String(80))
    outcome: Mapped[str | None] = mapped_column(String(40))
    mitre_tactics: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    raw: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    normalized: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    asset_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("assets.id", ondelete="SET NULL"), index=True
    )


class Alert(UUIDPrimaryKey, TimestampMixin, Base):
    __tablename__ = "alerts"
    __table_args__ = (
        Index("ix_alerts_status", "status"),
        Index("ix_alerts_severity", "severity"),
    )

    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    severity: Mapped[str] = mapped_column(String(16), default="medium", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="open", nullable=False)
    source: Mapped[str] = mapped_column(String(120), default="detection", nullable=False)
    rule_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("detection_rules.id", ondelete="SET NULL")
    )
    rule_name: Mapped[str | None] = mapped_column(String(160))
    asset_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("assets.id", ondelete="SET NULL"), index=True
    )
    assignee_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    incident_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("incidents.id", ondelete="SET NULL"), index=True
    )
    mitre_tactics: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    mitre_techniques: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    entities: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    event_ids: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    confidence: Mapped[int] = mapped_column(Integer, default=50, nullable=False)
    risk_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    asset: Mapped[Asset | None] = relationship(lazy="joined")


class Incident(UUIDPrimaryKey, TimestampMixin, Base):
    __tablename__ = "incidents"
    __table_args__ = (
        Index("ix_incidents_status", "status"),
        Index("ix_incidents_severity", "severity"),
    )

    reference: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    severity: Mapped[str] = mapped_column(String(16), default="medium", nullable=False)
    priority: Mapped[str] = mapped_column(String(16), default="P3", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="new", nullable=False)
    category: Mapped[str] = mapped_column(String(80), default="other", nullable=False)
    assignee_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    reporter: Mapped[str | None] = mapped_column(String(160))
    asset_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("assets.id", ondelete="SET NULL")
    )
    mitre_tactics: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    tags: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    impact: Mapped[str | None] = mapped_column(Text)
    root_cause: Mapped[str | None] = mapped_column(Text)
    resolution: Mapped[str | None] = mapped_column(Text)
    detected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    contained_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    sla_due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    timeline: Mapped[list["IncidentTimelineEntry"]] = relationship(
        back_populates="incident", cascade="all, delete-orphan", order_by="IncidentTimelineEntry.created_at"
    )
    evidence: Mapped[list["Evidence"]] = relationship(
        back_populates="incident", cascade="all, delete-orphan"
    )


class IncidentTimelineEntry(UUIDPrimaryKey, Base):
    __tablename__ = "incident_timeline"

    incident_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("incidents.id", ondelete="CASCADE"), index=True, nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    kind: Mapped[str] = mapped_column(String(40), default="note", nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    actor: Mapped[str | None] = mapped_column(String(160))
    detail: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)

    incident: Mapped[Incident] = relationship(back_populates="timeline")


class Evidence(UUIDPrimaryKey, TimestampMixin, Base):
    __tablename__ = "evidence"

    incident_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("incidents.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    kind: Mapped[str] = mapped_column(String(40), default="file", nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    sha256: Mapped[str | None] = mapped_column(String(64), index=True)
    size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    storage_path: Mapped[str | None] = mapped_column(String(500))
    collected_by: Mapped[str | None] = mapped_column(String(160))
    collected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    chain_of_custody: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    integrity_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    incident: Mapped[Incident | None] = relationship(back_populates="evidence")


class ThreatIndicator(UUIDPrimaryKey, TimestampMixin, Base):
    __tablename__ = "threat_indicators"
    __table_args__ = (
        Index("ix_intel_value", "value"),
        Index("ix_intel_type", "indicator_type"),
    )

    indicator_type: Mapped[str] = mapped_column(String(32), nullable=False)
    value: Mapped[str] = mapped_column(String(512), nullable=False)
    confidence: Mapped[int] = mapped_column(Integer, default=50, nullable=False)
    severity: Mapped[str] = mapped_column(String(16), default="medium", nullable=False)
    source: Mapped[str] = mapped_column(String(120), default="manual", nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    tags: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    tlp: Mapped[str] = mapped_column(String(8), default="amber", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="active", nullable=False)
    first_seen: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_seen: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    kill_chain: Mapped[str | None] = mapped_column(String(60))
    actor: Mapped[str | None] = mapped_column(String(160))
    campaign: Mapped[str | None] = mapped_column(String(160))
    enrichment: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)


class DetectionRule(UUIDPrimaryKey, TimestampMixin, Base):
    __tablename__ = "detection_rules"

    name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    description: Mapped[str | None] = mapped_column(Text)
    severity: Mapped[str] = mapped_column(String(16), default="medium", nullable=False)
    language: Mapped[str] = mapped_column(String(24), default="simple", nullable=False)
    logic: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    sigma_yaml: Mapped[str | None] = mapped_column(Text)
    mitre_tactics: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    mitre_techniques: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    matches_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_match_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    author: Mapped[str | None] = mapped_column(String(160))


class HuntQuery(UUIDPrimaryKey, TimestampMixin, Base):
    __tablename__ = "hunt_queries"

    name: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    query: Mapped[str] = mapped_column(Text, nullable=False)
    result_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[str | None] = mapped_column(String(160))
