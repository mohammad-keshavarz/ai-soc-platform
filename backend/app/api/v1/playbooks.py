"""SOAR playbooks and their execution history."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.crud import extra_filters, page_of, paginate
from app.api.deps import record_audit, require
from app.core.exceptions import NotFoundError
from app.core.pagination import Page, PageParams, page_params
from app.core.permissions import Permission
from app.db.session import get_db
from app.models.automation import Playbook, PlaybookRun
from app.models.identity import User
from app.schemas.automation import (
    PlaybookCreate,
    PlaybookRead,
    PlaybookRunRead,
    PlaybookRunRequest,
    PlaybookUpdate,
)
from app.schemas.common import Message
from app.services import playbooks as playbook_service

router = APIRouter(prefix="/playbooks", tags=["soar"])


def _read(p: Playbook) -> PlaybookRead:
    data = PlaybookRead.model_validate(p)
    data.run_count = len(p.runs)
    return data


@router.get("", response_model=Page[PlaybookRead])
def list_playbooks(
    params: PageParams = Depends(page_params),
    request: Request = None,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.PLAYBOOK_VIEW)),
) -> Page[PlaybookRead]:
    rows, total = paginate(
        db, Playbook, params,
        searchable=("name", "description", "category"),
        filters=extra_filters(request),
        default_sort="created_at",
    )
    return page_of([_read(p) for p in rows], total, params)


@router.get("/catalog")
def step_catalog(_: User = Depends(require(Permission.PLAYBOOK_VIEW))) -> dict:
    return {
        "actions": [
            {"action": key, "description": value,
             "requires_approval": key in playbook_service.HIGH_IMPACT_STEP_ACTIONS}
            for key, value in playbook_service.STEP_CATALOG.items()
        ]
    }


@router.get("/runs", response_model=Page[PlaybookRunRead])
def list_all_runs(
    params: PageParams = Depends(page_params),
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.PLAYBOOK_VIEW)),
) -> Page[PlaybookRunRead]:
    rows, total = paginate(db, PlaybookRun, params, default_sort="created_at")
    return page_of([PlaybookRunRead.model_validate(r) for r in rows], total, params)


@router.post("", response_model=PlaybookRead, status_code=201)
def create_playbook(
    payload: PlaybookCreate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.PLAYBOOK_MANAGE)),
) -> PlaybookRead:
    playbook = Playbook(**payload.model_dump())
    db.add(playbook)
    db.flush()
    record_audit(
        db, action="playbook.create", user=actor, resource_type="playbook",
        resource_id=playbook.id, detail={"name": playbook.name}, request=request,
    )
    db.commit()
    db.refresh(playbook)
    return _read(playbook)


@router.patch("/{playbook_id}", response_model=PlaybookRead)
def update_playbook(
    playbook_id: uuid.UUID,
    payload: PlaybookUpdate,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.PLAYBOOK_MANAGE)),
) -> PlaybookRead:
    playbook = db.get(Playbook, playbook_id)
    if playbook is None:
        raise NotFoundError("Playbook not found.")
    data = payload.model_dump(exclude_unset=True)
    if "steps" in data and data["steps"] is not None:
        data["steps"] = [s if isinstance(s, dict) else s for s in data["steps"]]
    for key, value in data.items():
        setattr(playbook, key, value)
    playbook.version += 1
    record_audit(
        db, action="playbook.update", user=actor, resource_type="playbook",
        resource_id=playbook.id, detail={"fields": sorted(data.keys())}, request=request,
    )
    db.commit()
    db.refresh(playbook)
    return _read(playbook)


@router.delete("/{playbook_id}", response_model=Message)
def delete_playbook(
    playbook_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.PLAYBOOK_MANAGE)),
) -> Message:
    playbook = db.get(Playbook, playbook_id)
    if playbook is None:
        raise NotFoundError("Playbook not found.")
    db.delete(playbook)
    record_audit(
        db, action="playbook.delete", user=actor, resource_type="playbook",
        resource_id=playbook_id, request=request,
    )
    db.commit()
    return Message(message="Playbook deleted.")


@router.get("/{playbook_id}", response_model=PlaybookRead)
def get_playbook(
    playbook_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.PLAYBOOK_VIEW)),
) -> PlaybookRead:
    playbook = db.get(Playbook, playbook_id)
    if playbook is None:
        raise NotFoundError("Playbook not found.")
    return _read(playbook)


@router.get("/{playbook_id}/runs", response_model=list[PlaybookRunRead])
def playbook_runs(
    playbook_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.PLAYBOOK_VIEW)),
) -> list[PlaybookRunRead]:
    playbook = db.get(Playbook, playbook_id)
    if playbook is None:
        raise NotFoundError("Playbook not found.")
    rows = db.scalars(
        select(PlaybookRun).where(PlaybookRun.playbook_id == playbook.id).order_by(PlaybookRun.created_at.desc())
    ).all()
    return [PlaybookRunRead.model_validate(r) for r in rows]


@router.post("/{playbook_id}/run", response_model=PlaybookRunRead, status_code=202)
def run_playbook(
    playbook_id: uuid.UUID,
    payload: PlaybookRunRequest | None = None,
    request: Request = None,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.PLAYBOOK_RUN)),
) -> PlaybookRunRead:
    playbook = db.get(Playbook, playbook_id)
    if playbook is None:
        raise NotFoundError("Playbook not found.")
    if not playbook.enabled:
        raise NotFoundError("This playbook is disabled.")
    run = playbook_service.start_run(
        db, playbook, actor=actor, context=(payload.context if payload else {})
    )
    record_audit(
        db, action="playbook.run", user=actor, resource_type="playbook_run",
        resource_id=run.id, detail={"playbook": playbook.name, "status": run.status}, request=request,
    )
    db.commit()
    db.refresh(run)
    return PlaybookRunRead.model_validate(run)
