"""Structured application logging with request correlation."""
from __future__ import annotations

import logging
import sys
from contextvars import ContextVar

from app.core.config import LOGS_DIR, settings

request_id_ctx: ContextVar[str] = ContextVar("request_id", default="-")


class RequestIdFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:  # noqa: A003
        record.request_id = request_id_ctx.get()
        return True


def configure_logging() -> None:
    level = logging.DEBUG if settings.debug else logging.INFO
    fmt = "%(asctime)s %(levelname)-7s [%(request_id)s] %(name)s: %(message)s"

    root = logging.getLogger()
    root.setLevel(level)
    for handler in list(root.handlers):
        root.removeHandler(handler)

    stream = logging.StreamHandler(sys.stdout)
    stream.setFormatter(logging.Formatter(fmt))
    stream.addFilter(RequestIdFilter())
    root.addHandler(stream)

    file_handler = logging.FileHandler(LOGS_DIR / "backend.log", encoding="utf-8")
    file_handler.setFormatter(logging.Formatter(fmt))
    file_handler.addFilter(RequestIdFilter())
    root.addHandler(file_handler)

    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
