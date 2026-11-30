"""Dashboard and platform health endpoints."""
from __future__ import annotations

import time

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.deps import require
from app.core.config import settings
from app.core.permissions import Permission
from app.core.security import utcnow
from app.db.session import get_db
from app.models.identity import User
from app.schemas.automation import DashboardOverview, DashboardStats, HealthStatus
from app.services import dashboard as dashboard_service
from app.services.realtime import manager

router = APIRouter(tags=["dashboard"])

_STARTED_AT = time.time()


@router.get("/dashboard/overview", response_model=DashboardOverview)
def overview(
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.DASHBOARD_VIEW)),
) -> DashboardOverview:
    return DashboardOverview.model_validate(dashboard_service.overview(db))


@router.get("/dashboard/stats", response_model=DashboardStats)
def stats(
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.DASHBOARD_VIEW)),
) -> DashboardStats:
    return DashboardStats.model_validate(dashboard_service.stats(db))


@router.get("/health", response_model=HealthStatus)
def health(db: Session = Depends(get_db)) -> HealthStatus:
    database_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001
        database_status = "unavailable"

    from app.agents.providers import get_provider

    provider = get_provider()
    components = [
        {"name": "API", "status": "ok", "detail": f"v{settings.app_version}"},
        {"name": "Database", "status": database_status, "detail": db.bind.dialect.name},
        {"name": "Realtime", "status": "ok", "detail": f"{manager.connection_count} clients"},
        {"name": "AI provider", "status": "ok", "detail": provider.name},
    ]
    overall = "ok" if database_status == "ok" else "degraded"
    return HealthStatus(
        status=overall,
        version=settings.app_version,
        database=db.bind.dialect.name,
        ai_provider=provider.name,
        uptime_seconds=round(time.time() - _STARTED_AT, 1),
        components=components,
    )
