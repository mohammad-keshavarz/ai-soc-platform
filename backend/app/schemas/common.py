"""Common schema primitives."""
from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any

from pydantic import BaseModel, ConfigDict, StringConstraints

# Deliberately permissive: internal SOC deployments legitimately use domains such
# as ``corp.local`` or ``soc.internal`` that public email validators reject.
EmailAddress = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        to_lower=True,
        max_length=255,
        pattern=r"^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.\-]+@[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]+)+$",
    ),
]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)


class Message(BaseModel):
    message: str
    detail: Any | None = None


class ErrorBody(BaseModel):
    code: str
    message: str
    detail: Any | None = None


class ErrorResponse(BaseModel):
    error: ErrorBody


class TimeSeriesPoint(BaseModel):
    bucket: datetime
    count: int


class NameCount(BaseModel):
    name: str
    count: int


class IdName(ORMModel):
    id: str
    name: str
