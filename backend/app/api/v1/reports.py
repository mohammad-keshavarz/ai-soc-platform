"""Report generation and download."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.crud import extra_filters, page_of, paginate
from app.api.deps import record_audit, require
from app.core.config import PROJECT_ROOT
from app.core.exceptions import NotFoundError
from app.core.pagination import Page, PageParams, page_params
from app.core.permissions import Permission
from app.db.session import get_db
from app.models.automation import Report
from app.models.identity import User
from app.schemas.automation import ReportRead, ReportRequest
from app.services import reports as report_service

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("", response_model=Page[ReportRead])
def list_reports(
    params: PageParams = Depends(page_params),
    request: Request = None,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.REPORT_VIEW)),
) -> Page[ReportRead]:
    rows, total = paginate(
        db, Report, params,
        searchable=("title", "kind", "generated_by"),
        filters=extra_filters(request),
        default_sort="created_at",
    )
    return page_of([ReportRead.model_validate(r) for r in rows], total, params)


@router.get("/kinds")
def report_kinds(_: User = Depends(require(Permission.REPORT_VIEW))) -> dict:
    return {
        "kinds": [
            {"key": "soc_operations", "label": "SOC Operations"},
            {"key": "incident", "label": "Incidents"},
            {"key": "vulnerability", "label": "Vulnerabilities"},
            {"key": "threat_intel", "label": "Threat Intelligence"},
            {"key": "asset", "label": "Assets"},
            {"key": "automation", "label": "Automation"},
            {"key": "audit", "label": "Audit"},
        ],
        "formats": ["pdf", "csv"],
    }


@router.post("", response_model=ReportRead, status_code=201)
def generate_report(
    payload: ReportRequest,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.REPORT_GENERATE)),
) -> ReportRead:
    report = report_service.generate(
        db,
        kind=payload.kind,
        fmt=payload.format,
        title=payload.title,
        params=payload.params,
        user=actor,
        locale=actor.locale or "en",
    )
    record_audit(
        db, action="report.generate", user=actor, resource_type="report",
        resource_id=report.id, detail={"kind": payload.kind, "format": payload.format}, request=request,
    )
    db.commit()
    return ReportRead.model_validate(report)


@router.get("/{report_id}/download")
def download_report(
    report_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.REPORT_VIEW)),
) -> FileResponse:
    report = db.get(Report, report_id)
    if report is None or not report.file_path:
        raise NotFoundError("Report not found.")
    path = PROJECT_ROOT / report.file_path
    if not path.exists():
        raise NotFoundError("Report file is missing from storage.")
    media = "application/pdf" if report.format == "pdf" else "text/csv"
    return FileResponse(path, media_type=media, filename=f"{report.kind}-{report.id}.{report.format}")
