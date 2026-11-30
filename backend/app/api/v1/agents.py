"""Multi-agent execution and activity history."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.agents.catalog import AGENTS, AGENTS_BY_KEY
from app.agents.engine import run_task
from app.api.crud import extra_filters, page_of, paginate
from app.api.deps import record_audit, require
from app.core.exceptions import NotFoundError, ValidationError
from app.core.pagination import Page, PageParams, page_params
from app.core.permissions import Permission
from app.core.security import utcnow
from app.db.session import get_db
from app.models.automation import AgentDefinition, AgentTask
from app.models.identity import User
from app.schemas.automation import AgentDefinitionRead, AgentRunRequest, AgentTaskRead

router = APIRouter(prefix="/agents", tags=["agents"])


@router.get("", response_model=list[AgentDefinitionRead])
def list_agents(
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.AGENT_VIEW)),
) -> list[AgentDefinitionRead]:
    definitions = db.scalars(select(AgentDefinition).order_by(AgentDefinition.key)).all()
    if not definitions:
        # Fall back to the in-code catalog if seeding has not run yet.
        return [AgentDefinitionRead.model_validate(_catalog_stub(spec)) for spec in AGENTS]
    return [AgentDefinitionRead.model_validate(d) for d in definitions]


class _CatalogStub:
    """Minimal object exposing the fields AgentDefinitionRead needs."""

    def __init__(self, spec):
        self.id = uuid.uuid5(uuid.NAMESPACE_DNS, f"agent.{spec.key}")
        self.key = spec.key
        self.name = spec.name
        self.role = spec.role
        self.description = spec.description
        self.allowed_tools = list(spec.allowed_tools)
        self.input_schema = spec.input_schema
        self.output_schema = spec.output_schema
        self.max_runtime_seconds = spec.max_runtime_seconds
        self.max_tokens = spec.max_tokens
        self.enabled = True
        self.requires_approval_for_actions = True
        self.color = spec.color


def _catalog_stub(spec) -> _CatalogStub:
    return _CatalogStub(spec)


@router.get("/summary")
def agent_summary(
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.AGENT_VIEW)),
) -> dict:
    by_status = {
        status: int(db.scalar(
            select(func.count()).select_from(AgentTask).where(AgentTask.status == status)
        ) or 0)
        for status in ("queued", "running", "completed", "failed")
    }
    by_agent = [
        {"name": key, "count": int(count)}
        for key, count in db.execute(
            select(AgentTask.agent_key, func.count()).group_by(AgentTask.agent_key)
        ).all()
    ]
    total = int(db.scalar(select(func.count()).select_from(AgentTask)) or 0)
    avg_conf = db.scalar(
        select(func.avg(AgentTask.confidence)).where(AgentTask.status == "completed")
    )
    return {
        "by_status": by_status,
        "by_agent": by_agent,
        "total_tasks": total,
        "average_confidence": round(float(avg_conf), 2) if avg_conf is not None else None,
        "providers": ["rules", "openai"],
    }


@router.get("/tasks", response_model=Page[AgentTaskRead])
def list_tasks(
    params: PageParams = Depends(page_params),
    request: Request = None,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.AGENT_VIEW)),
) -> Page[AgentTaskRead]:
    rows, total = paginate(
        db, AgentTask, params,
        searchable=("agent_key", "task_type", "summary"),
        filters=extra_filters(request),
        default_sort="created_at",
    )
    return page_of([AgentTaskRead.model_validate(t) for t in rows], total, params)


@router.post("/tasks", response_model=AgentTaskRead, status_code=201)
def create_task(
    payload: AgentRunRequest,
    request: Request,
    db: Session = Depends(get_db),
    actor: User = Depends(require(Permission.AGENT_RUN)),
) -> AgentTaskRead:
    if payload.agent_key not in AGENTS_BY_KEY:
        raise ValidationError(f"Unknown agent '{payload.agent_key}'.")
    task = run_task(
        db,
        agent_key=payload.agent_key,
        task_type=payload.task_type,
        task_input=payload.input,
        requested_by=actor.full_name,
    )
    record_audit(
        db, action="agent.run", user=actor, resource_type="agent_task",
        resource_id=task.id,
        detail={"agent": payload.agent_key, "status": task.status, "confidence": task.confidence},
        request=request,
    )
    db.commit()
    return AgentTaskRead.model_validate(task)


@router.get("/tasks/{task_id}", response_model=AgentTaskRead)
def get_task(
    task_id: uuid.UUID,
    db: Session = Depends(get_db),
    _: User = Depends(require(Permission.AGENT_VIEW)),
) -> AgentTaskRead:
    task = db.get(AgentTask, task_id)
    if task is None:
        raise NotFoundError("Agent task not found.")
    return AgentTaskRead.model_validate(task)
