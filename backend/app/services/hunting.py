"""A small, predictable hunt query language.

Syntax (all terms are combined with AND):

    severity:high                     exact match
    message~powershell                case-insensitive contains
    host:web-*                        wildcard match
    dst_port:445                      numeric equality
    raw.bytes_out>5000000             numeric comparison
    src_ip!=10.0.0.1                  inequality
    powershell                        bare term -> searched in message/host/user

Fields map to Event columns; ``raw.<key>`` and ``normalized.<key>`` reach into JSON.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

from sqlalchemy import Select, cast, or_, select, String
from sqlalchemy.orm import Session

from app.models.soc import Event

TERM_RE = re.compile(r"^(?P<field>[a-zA-Z_][\w.]*)(?P<op>~|!=|>=|<=|>|<|=|:)(?P<value>.+)$")

SIMPLE_FIELDS = {
    "source", "event_type", "severity", "message", "src_ip", "dst_ip",
    "src_port", "dst_port", "protocol", "host", "user_name", "action", "outcome",
}
NUMERIC_FIELDS = {"src_port", "dst_port"}


@dataclass
class Term:
    field: str | None
    op: str
    value: str


def parse(query: str) -> list[Term]:
    terms: list[Term] = []
    for raw in _split_terms(query):
        match = TERM_RE.match(raw)
        if match:
            terms.append(Term(match["field"], match["op"], match["value"].strip("\"'")))
        else:
            terms.append(Term(None, "~", raw))
    return terms


def _split_terms(query: str) -> list[str]:
    """Split on whitespace while keeping quoted values together."""
    tokens: list[str] = []
    current: list[str] = []
    quote: str | None = None
    for char in query.strip():
        if quote:
            if char == quote:
                quote = None
            else:
                current.append(char)
            continue
        if char in "\"'":
            quote = char
            continue
        if char.isspace():
            if current:
                tokens.append("".join(current))
                current = []
            continue
        current.append(char)
    if current:
        tokens.append("".join(current))
    return [t for t in tokens if t and t.upper() not in {"AND"}]


def _json_field(column, key: str):
    return column[key].as_string()


def build_statement(terms: list[Term]) -> Select:
    stmt = select(Event)
    columns = Event.__table__.columns
    for term in terms:
        if term.field is None:
            pattern = f"%{term.value}%"
            stmt = stmt.where(
                or_(
                    Event.message.ilike(pattern),
                    Event.host.ilike(pattern),
                    Event.user_name.ilike(pattern),
                )
            )
            continue

        if term.field.startswith("raw."):
            column = _json_field(Event.raw, term.field[4:])
        elif term.field.startswith("normalized."):
            column = _json_field(Event.normalized, term.field[9:])
        elif term.field in columns:
            column = getattr(Event, term.field)
        else:
            continue

        value = term.value
        if term.op in {">", "<", ">=", "<="}:
            try:
                number = float(value)
            except ValueError:
                continue
            if term.field in NUMERIC_FIELDS:
                expr = column
            else:
                expr = cast(column, String)
            stmt = stmt.where(
                {
                    ">": expr > number if term.field in NUMERIC_FIELDS else expr > value,
                    "<": expr < number if term.field in NUMERIC_FIELDS else expr < value,
                    ">=": expr >= number if term.field in NUMERIC_FIELDS else expr >= value,
                    "<=": expr <= number if term.field in NUMERIC_FIELDS else expr <= value,
                }[term.op]
            )
        elif term.op == "~":
            stmt = stmt.where(column.ilike(f"%{value}%"))
        elif term.op == "!=":
            stmt = stmt.where(column != value)
        elif "*" in value:
            stmt = stmt.where(column.ilike(value.replace("*", "%")))
        else:
            stmt = stmt.where(column == value)
    return stmt


def run(db: Session, query: str, limit: int = 200) -> list[Event]:
    terms = parse(query)
    if not terms:
        return []
    stmt = build_statement(terms).order_by(Event.timestamp.desc()).limit(limit)
    return list(db.scalars(stmt).all())
