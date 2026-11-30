"""Reusable query helpers: search, filtering, sorting, pagination."""
from __future__ import annotations

from datetime import datetime
from typing import Any

from fastapi import Request
from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.core.pagination import Page, PageParams

RESERVED_PARAMS = {"page", "size", "q", "sort", "order", "date_from", "date_to"}


def extra_filters(request: Request) -> dict[str, str]:
    """Any query parameter that is not a pagination/search control."""
    return {
        key: value
        for key, value in request.query_params.items()
        if key not in RESERVED_PARAMS and value != ""
    }


def _apply_filters(stmt: Select, model: Any, filters: dict[str, str]) -> Select:
    columns = {c.key: c for c in model.__table__.columns}
    for key, value in filters.items():
        column = columns.get(key)
        if column is None:
            continue
        if value.lower() in {"true", "false"}:
            stmt = stmt.where(column.is_(value.lower() == "true"))
        elif value == "null":
            stmt = stmt.where(column.is_(None))
        elif "," in value:
            stmt = stmt.where(column.in_([v.strip() for v in value.split(",")]))
        else:
            stmt = stmt.where(column == value)
    return stmt


def _apply_search(stmt: Select, model: Any, term: str, searchable: tuple[str, ...]) -> Select:
    columns = {c.key: c for c in model.__table__.columns}
    clauses = []
    for field in searchable:
        column = columns.get(field)
        if column is not None:
            clauses.append(column.ilike(f"%{term}%"))
    if clauses:
        stmt = stmt.where(or_(*clauses))
    return stmt


def _apply_sort(
    stmt: Select, model: Any, params: PageParams, default_sort: str
) -> Select:
    columns = {c.key: c for c in model.__table__.columns}
    field = params.sort if params.sort in columns else default_sort
    column = columns.get(field)
    if column is None:
        return stmt
    return stmt.order_by(column.desc() if params.order == "desc" else column.asc())


def paginate(
    db: Session,
    model: Any,
    params: PageParams,
    *,
    searchable: tuple[str, ...] = (),
    filters: dict[str, str] | None = None,
    default_sort: str = "created_at",
    base_stmt: Select | None = None,
    date_column: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> tuple[list[Any], int]:
    stmt = base_stmt if base_stmt is not None else select(model)
    if params.q and searchable:
        stmt = _apply_search(stmt, model, params.q, searchable)
    if filters:
        stmt = _apply_filters(stmt, model, filters)
    if date_column and (date_from or date_to):
        column = model.__table__.columns.get(date_column)
        if column is not None:
            if date_from:
                stmt = stmt.where(column >= date_from)
            if date_to:
                stmt = stmt.where(column <= date_to)

    count_stmt = select(func.count()).select_from(stmt.order_by(None).subquery())
    total = db.scalar(count_stmt) or 0

    stmt = _apply_sort(stmt, model, params, default_sort)
    rows = list(db.scalars(stmt.offset(params.offset).limit(params.size)).unique().all())
    return rows, total


def page_of(items: list[Any], total: int, params: PageParams) -> Page:
    return Page.build(items=items, total=total, params=params)


def apply_updates(instance: Any, payload: Any, *, exclude: set[str] | None = None) -> list[str]:
    """Assign non-null fields from a pydantic update model. Returns changed field names."""
    exclude = exclude or set()
    changed: list[str] = []
    data = payload.model_dump(exclude_unset=True) if hasattr(payload, "model_dump") else dict(payload)
    for key, value in data.items():
        if key in exclude:
            continue
        if getattr(instance, key, None) != value:
            setattr(instance, key, value)
            changed.append(key)
    return changed
