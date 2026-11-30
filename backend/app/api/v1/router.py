"""Aggregate API router."""
from __future__ import annotations

from fastapi import APIRouter

from app.api.v1 import (
    access,
    agents,
    alerts,
    assets,
    audit,
    auth,
    dashboard,
    detections,
    events,
    incidents,
    integrations,
    playbooks,
    reports,
    search,
    threat_intel,
    users,
    vulnerabilities,
    approvals,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(dashboard.router)
api_router.include_router(users.router)
api_router.include_router(access.router)
api_router.include_router(audit.router)
api_router.include_router(assets.router)
api_router.include_router(vulnerabilities.router)
api_router.include_router(events.router)
api_router.include_router(alerts.router)
api_router.include_router(incidents.router)
api_router.include_router(threat_intel.router)
api_router.include_router(detections.router)
api_router.include_router(playbooks.router)
api_router.include_router(approvals.router)
api_router.include_router(agents.router)
api_router.include_router(integrations.router)
api_router.include_router(reports.router)
api_router.include_router(search.router)
