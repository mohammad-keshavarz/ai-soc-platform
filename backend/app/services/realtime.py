"""In-process realtime fan-out over WebSocket.

A single worker process is assumed (the modular monolith deployment). If the
platform is later scaled horizontally this is the seam to replace with Redis
pub/sub; the message contract stays identical.
"""
from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime
from typing import Any

from fastapi import WebSocket

logger = logging.getLogger(__name__)


class ConnectionManager:
    def __init__(self) -> None:
        self._connections: set[WebSocket] = set()
        self._loop: asyncio.AbstractEventLoop | None = None

    def bind_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections.add(websocket)
        self._loop = asyncio.get_running_loop()

    def disconnect(self, websocket: WebSocket) -> None:
        self._connections.discard(websocket)

    async def _send_all(self, message: str) -> None:
        dead: list[WebSocket] = []
        for connection in list(self._connections):
            try:
                await connection.send_text(message)
            except Exception:  # noqa: BLE001
                dead.append(connection)
        for connection in dead:
            self._connections.discard(connection)

    async def broadcast_async(self, event: str, payload: dict[str, Any]) -> None:
        message = json.dumps(
            {"event": event, "payload": payload, "ts": datetime.utcnow().isoformat()},
            default=str,
        )
        await self._send_all(message)

    def broadcast(self, event: str, payload: dict[str, Any]) -> None:
        """Thread-safe broadcast callable from synchronous request handlers."""
        if self._loop is None or not self._connections:
            return
        try:
            asyncio.run_coroutine_threadsafe(self.broadcast_async(event, payload), self._loop)
        except RuntimeError:  # pragma: no cover - loop shutting down
            logger.debug("Realtime broadcast skipped: loop unavailable")

    @property
    def connection_count(self) -> int:
        return len(self._connections)


manager = ConnectionManager()
