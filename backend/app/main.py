"""FireGuard Intelligence API."""
import asyncio
import logging
import mimetypes
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import inspect, select
from starlette.staticfiles import StaticFiles

from app.api import actions, public
from app.core.config import settings
from app.core.events import hub, record
from app.db.models import Base, DataSource
from app.db.session import SessionLocal, engine
from app.services import health, ingest, seed

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)     # httpx logs full addresses, and FIRMS puts the key in the address
log = logging.getLogger("fireguard")
for t, e in (("text/javascript", ".js"), ("text/javascript", ".mjs"), ("text/css", ".css"), ("font/woff2", ".woff2"), ("image/svg+xml", ".svg"), ("application/wasm", ".wasm")):
    mimetypes.add_type(t, e)     # Windows can map .js to text/plain


async def every(minutes: float, job, first: float = 0):
    await asyncio.sleep(first)
    while True:
        try:
            await run_in_threadpool(job)
        except Exception as e:
            log.warning("Scheduled job failed: %s", e)
        await asyncio.sleep(60 * minutes)


def scheduled_ingestion():
    with SessionLocal() as db:
        on = db.scalar(select(DataSource.is_enabled).where(DataSource.code == "firms_api"))
    if on:
        ingest.run(1)


@asynccontextmanager
async def lifespan(_: FastAPI):
    s = settings()
    if s.is_sqlite:
        Base.metadata.create_all(engine)
    elif not inspect(engine).has_table("geographic_regions"):
        raise RuntimeError("The database has no tables. Run supabase/migrations first.")
    with SessionLocal() as db:
        fresh = await run_in_threadpool(seed.seed, db)
    hub.loop = asyncio.get_running_loop()
    record("api", "Server started" + (" and loaded the Colab export" if fresh else ""))
    tasks = [asyncio.create_task(every(s.source_check_minutes, health.check_sources, 1))]
    if s.firms_map_key and s.ingest_interval_minutes:
        tasks.append(asyncio.create_task(every(s.ingest_interval_minutes, scheduled_ingestion, 5)))
    yield
    for t in tasks:
        t.cancel()


app = FastAPI(title="FireGuard Intelligence API", version="1.0.0", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)
app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in settings().cors_origins.split(",") if o.strip()], allow_methods=["GET", "POST", "PATCH"], allow_headers=["Authorization", "Content-Type"])
app.include_router(public.router, prefix="/api/v1")
app.include_router(actions.router, prefix="/api/v1")


@app.exception_handler(Exception)
async def unexpected(request: Request, exc: Exception):
    log.exception("Unhandled error on %s", request.url.path)
    await run_in_threadpool(record, "api", f"Unexpected error on {request.url.path}: {type(exc).__name__}", "error", "failed")
    return JSONResponse(dict(detail="The server could not finish this request. The error was logged."), 500)


@app.get("/api/health", tags=["System"])
def liveness():
    d = health.database()
    return JSONResponse(dict(status="ok" if d["status"] == "online" else "degraded", database=d["status"]), 200 if d["status"] == "online" else 503)


@app.websocket("/ws")
async def websocket(ws: WebSocket):
    await hub.join(ws)
    try:
        await hub.send("clients", dict(count=len(hub.clients)))
        while True:
            try:
                await asyncio.wait_for(ws.receive_text(), 25)
            except asyncio.TimeoutError:
                await ws.send_json(dict(type="ping"))
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        hub.leave(ws)


# The built frontend, when present, is served from the same address.
dist = settings().static_dir
if dist.exists():
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            return JSONResponse(dict(detail="Not found"), 404)
        f = (dist / path).resolve()
        return FileResponse(f if path and f.is_file() and f.is_relative_to(dist.resolve()) else dist / "index.html")
