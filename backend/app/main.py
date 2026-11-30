"""FastAPI application entrypoint."""
from __future__ import annotations

import logging
import time
import uuid
from collections import defaultdict, deque
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging, request_id_ctx
from app.core.security import JWTError, decode_token
from app.db.bootstrap import bootstrap
from app.services.realtime import manager

configure_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.environment in {"development", "test"}:
        bootstrap()
    else:
        logger.info("Production mode: schema managed by Alembic, no auto-bootstrap.")
    logger.info("%s %s started", settings.app_name, settings.app_version)
    yield
    logger.info("Shutting down")


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "AI SOC Platform API — assets, vulnerabilities, telemetry, detections, "
        "incidents, threat intelligence, SOAR, multi-agent analysis and reporting."
    ),
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)

# --------------------------------------------------------------------------
# In-memory rate limiting (single-process deployment)
# --------------------------------------------------------------------------
_hits: dict[str, deque[float]] = defaultdict(deque)


def _rate_limited(key: str, limit: int, window: float = 60.0) -> bool:
    now = time.time()
    bucket = _hits[key]
    while bucket and now - bucket[0] > window:
        bucket.popleft()
    if len(bucket) >= limit:
        return True
    bucket.append(now)
    return False


@app.middleware("http")
async def observability_and_limits(request: Request, call_next):
    request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
    token = request_id_ctx.set(request_id)
    started = time.perf_counter()
    client = request.client.host if request.client else "unknown"

    is_login = request.url.path.endswith("/auth/login")
    limit = settings.login_rate_limit_per_minute if is_login else settings.rate_limit_per_minute
    if _rate_limited(f"{client}:{request.url.path}", limit):
        request_id_ctx.reset(token)
        return JSONResponse(
            status_code=429,
            content={"error": {"code": "rate_limited", "message": "Too many requests. Slow down."}},
        )

    try:
        response = await call_next(request)
    finally:
        duration_ms = (time.perf_counter() - started) * 1000
        if not request.url.path.startswith(("/api/docs", "/api/openapi", "/api/redoc")):
            logger.info(
                "%s %s -> %.1fms", request.method, request.url.path, duration_ms
            )
        request_id_ctx.reset(token)

    response.headers["x-request-id"] = request_id
    response.headers["x-response-time-ms"] = f"{(time.perf_counter() - started) * 1000:.1f}"
    response.headers["x-content-type-options"] = "nosniff"
    response.headers["x-frame-options"] = "DENY"
    response.headers["referrer-policy"] = "no-referrer"
    return response


app.include_router(api_router, prefix=settings.api_prefix)


@app.get("/", tags=["meta"])
def root() -> dict:
    return {
        "name": settings.app_name,
        "version": settings.app_version,
        "docs": "/api/docs",
        "health": f"{settings.api_prefix}/health",
    }


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    token = websocket.query_params.get("token")
    if not token:
        await websocket.close(code=4401)
        return
    try:
        claims = decode_token(token)
        if claims.get("type") != "access":
            raise JWTError("wrong token type")
    except JWTError:
        await websocket.close(code=4401)
        return

    await manager.connect(websocket)
    try:
        await websocket.send_json({"event": "connected", "payload": {"status": "ok"}})
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:  # noqa: BLE001
        manager.disconnect(websocket)
