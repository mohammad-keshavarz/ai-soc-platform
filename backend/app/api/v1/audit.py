"""Audit log access."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api.crud import extra_filters, page_of, paginate
from app.api.deps import require
from app.core.pagination import Page, PageParams, page_params
from app.core.permissions import Permission
from app.db.session import get_db
from app.models.identity import AuditLog, User
from app.schemas.identity import AuditRead

router = APIRouter(prefix="/audit", tags=["audit"])


@router.get("", response_model=Page[AuditRead])
def list_audit(
    params: PageParams = Depends(page_params),
    request: Request = None,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.AUDIT_VIEW)),
) -> Page[AuditRead]:
    rows, total = paginate(
        db, AuditLog, params,
        searchable=("action", "actor_email", "resource_type", "resource_id"),
        filters=extra_filters(request),
        default_sort="created_at",
    )
    return page_of([AuditRead.model_validate(a) for a in rows], total, params)
