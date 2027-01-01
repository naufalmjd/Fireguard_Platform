"""WebSocket hub and system log. Every log entry is stored and broadcast."""
import asyncio
import json
import logging
from datetime import datetime, timezone

from fastapi import WebSocket

from app.db.models import SystemLog
from app.db.session import SessionLocal

logger = logging.getLogger("fireguard")


class Hub:
    def __init__(self) -> None:
        self.clients: set[WebSocket] = set()
        self.loop: asyncio.AbstractEventLoop | None = None

    async def join(self, ws: WebSocket) -> None:
        await ws.accept()
        self.clients.add(ws)

    def leave(self, ws: WebSocket) -> None:
        self.clients.discard(ws)

    async def send(self, kind: str, data: dict) -> None:
        text = json.dumps(dict(type=kind, at=datetime.now(timezone.utc).isoformat(), data=data), default=str)
        for ws in list(self.clients):
            try:
                await asyncio.wait_for(ws.send_text(text), 5)
            except Exception:
                self.leave(ws)

    def publish(self, kind: str, data: dict) -> None:
        """Safe to call from worker threads."""
        if self.loop and self.loop.is_running():
            asyncio.run_coroutine_threadsafe(self.send(kind, data), self.loop)


hub = Hub()


def record(service: str, event: str, severity: str = "info", status: str = "ok") -> None:
    getattr(logger, severity if severity != "info" else "info")("%s | %s | %s", service, status, event)
    # The event list is public. Technical details of an error stay in the server log above.
    if severity == "error":
        event = event.split(":", 1)[0].strip().rstrip(".") + ". Details are in the server log."
    try:
        with SessionLocal() as db:
            row = SystemLog(service=service, event=event[:1000], severity=severity, status=status)
            db.add(row)
            db.commit()
            hub.publish("log", dict(id=row.id, timestamp=row.timestamp, service=service, event=row.event, severity=severity, status=status))
    except Exception:
        logger.exception("System log could not be stored")