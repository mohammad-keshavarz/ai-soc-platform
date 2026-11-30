"""Approval workflow for high-impact actions.

Nothing disruptive is executed on request. Instead an ``ApprovalRequest`` is
created, a human with ``approval:decide`` reviews it, and only then does the
linked action run.
"""
from __future__ import annotations

import uuid
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, NotFoundError
from app.core.security import as_aware, utcnow
from app.models.automation import ApprovalRequest
from app.models.identity import User


def create_request(
    db: Session,
    *,
    action: str,
    title: str,
    user: User | None = None,
    resource_type: str = "",
    resource_id: str | None = None,
    reason: str | None = None,
    payload: dict | None = None,
    risk_level: str = "high",
    ttl_hours: int = 24,
) -> ApprovalRequest:
    request = ApprovalRequest(
        action=action,
        title=title,
        resource_type=resource_type,
        resource_id=resource_id,
        reason=reason,
        payload=payload or {},
        status="pending",
        risk_level=risk_level,
        requested_by=user.full_name if user else "system",
        requested_by_id=user.id if user else None,
        expires_at=utcnow() + timedelta(hours=ttl_hours),
        created_at=utcnow(),
    )
    db.add(request)
    db.flush()
    return request


def get_pending(db: Session, request_id) -> ApprovalRequest:
    request = db.get(ApprovalRequest, request_id)
    if request is None:
        raise NotFoundError("Approval request not found.")
    return request


def decide(
    db: Session,
    *,
    request_id,
    decision: str,
    note: str | None,
    approver: User,
) -> ApprovalRequest:
    request = get_pending(db, request_id)
    if request.status != "pending":
        raise ConflictError(f"Approval request is already '{request.status}'.")
    if request.expires_at and as_aware(request.expires_at) < utcnow():
        request.status = "expired"
        db.commit()
        raise ConflictError("Approval request has expired.")

    request.status = decision
    request.decided_by = approver.full_name
    request.decided_by_id = approver.id
    request.decided_at = utcnow()
    request.decision_note = note
    db.flush()

    if decision == "approved":
        _execute_approved_action(db, request, approver)

    db.commit()
    db.refresh(request)
    return request


def _as_uuid(value) -> uuid.UUID | None:
    if value is None:
        return None
    if isinstance(value, uuid.UUID):
        return value
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError):
        return None


def _execute_approved_action(db: Session, request: ApprovalRequest, approver: User) -> None:
    """Perform the action that was approved, or resume the linked playbook run."""
    payload = request.payload or {}
    playbook_run_id = _as_uuid(payload.get("playbook_run_id"))
    if playbook_run_id:
        from app.services.playbooks import resume_run

        resume_run(db, playbook_run_id, approver)
        return

    if request.action == "asset.isolate":
        from app.models.soc import Asset, AssetHistory

        asset = db.get(Asset, _as_uuid(payload.get("asset_id")))
        if asset:
            asset.status = "isolated"
            db.add(
                AssetHistory(
                    asset_id=asset.id,
                    created_at=utcnow(),
                    change_type="isolation",
                    summary=f"Asset isolated after approval by {approver.full_name}",
                    detail={"approval_id": str(request.id)},
                    actor=approver.full_name,
                )
            )
    elif request.action == "asset.restore":
        from app.models.soc import Asset, AssetHistory

        asset = db.get(Asset, _as_uuid(payload.get("asset_id")))
        if asset:
            asset.status = "active"
            db.add(
                AssetHistory(
                    asset_id=asset.id,
                    created_at=utcnow(),
                    change_type="restore",
                    summary=f"Asset restored after approval by {approver.full_name}",
                    detail={"approval_id": str(request.id)},
                    actor=approver.full_name,
                )
            )
    elif request.action == "alert.close":
        from app.models.soc import Alert

        alert = db.get(Alert, _as_uuid(payload.get("alert_id")))
        if alert:
            alert.status = "closed"
            alert.closed_at = utcnow()


def list_pending(db: Session) -> list[ApprovalRequest]:
    return list(
        db.scalars(
            select(ApprovalRequest)
            .where(ApprovalRequest.status == "pending")
            .order_by(ApprovalRequest.created_at.desc())
        ).all()
    )
