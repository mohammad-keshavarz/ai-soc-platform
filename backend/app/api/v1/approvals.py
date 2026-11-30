"""Approval queue for high-impact actions."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api.crud import extra_filters, page_of, paginate
from app.api.deps import record_audit, require
from app.core.pagination import Page, PageParams, page_params
from app.core.permissions import Permission
from app.db.session import get_db
from app.models.automation import ApprovalRequest
from app.models.identity import User
from app.schemas.automation import ApprovalCreate, ApprovalDecision, ApprovalRead
from app.services import approvals

router = APIRouter(prefix="/approvals", tags=["approvals"])


@router.get("", response_model=Page[ApprovalRead])
def list_approvals(
    params: PageParams = Depends(page_params),
    request: Request = None,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.APPROVAL_VIEW)),
) -> Page[ApprovalRead]:
    rows, total = paginate(
        db, ApprovalRequest, params,
        searchable=("title", "action", "reason"),
        filters=extra_filters(request),
        default_sort="created_at",
    )
    return page_of([ApprovalRead.model_validate(a) for a in rows], total, params)


@router.post("", response_model=ApprovalRead, status_code=201)
def create_approval(
    payload: ApprovalCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.APPROVAL_VIEW)),
) -> ApprovalRead:
    approval = approvals.create_request(
        db,
        action=payload.action,
        title=payload.title,
        user=actor,
        resource_type=payload.resource_type,
        resource_id=payload.resource_id,
        reason=payload.reason,
        payload=payload.payload,
        risk_level=payload.risk_level,
    )
    record_audit(
        db, action="approval.create", user=actor, resource_type="approval",
        resource_id=approval.id, detail={"action": payload.action}, request=request,
    )
    db.commit()
    db.refresh(approval)
    return ApprovalRead.model_validate(approval)


@router.get("/{approval_id}", response_model=ApprovalRead)
def get_approval(
    approval_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.APPROVAL_VIEW)),
) -> ApprovalRead:
    return ApprovalRead.model_validate(approvals.get_pending(db, approval_id))


@router.post("/{approval_id}/decide", response_model=ApprovalRead)
def decide_approval(
    approval_id: uuid.UUID,
    payload: ApprovalDecision,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.APPROVAL_DECIDE)),
) -> ApprovalRead:
    approval = approvals.decide(
        db,
        request_id=approval_id,
        decision=payload.decision,
        note=payload.note,
        approver=actor,
    )
    record_audit(
        db, action=f"approval.{payload.decision}", user=actor, resource_type="approval",
        resource_id=approval.id, detail={"action": approval.action}, request=request,
    )
    db.commit()
    db.refresh(approval)
    return ApprovalRead.model_validate(approval)
