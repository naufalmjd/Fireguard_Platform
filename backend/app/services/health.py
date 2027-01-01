"""Live health checks. Nothing here reports a status that was not measured."""
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from functools import lru_cache

import httpx
from sqlalchemy import func, select, text

from app.core.config import settings
from app.core.events import hub, record
from app.db.models import DataSource, Hotspot
from app.db.session import SessionLocal
from app.services import ingest, predict

started = datetime.now(timezone.utc)


def _timed(fn, include_details: bool = False) -> dict:
    t = time.perf_counter()
    try:
        r = fn() or {}
        return dict(status=r.pop("status", "online"), latency_ms=round(1000 * (time.perf_counter() - t), 1), **r)
    except Exception as e:
        return dict(status="offline", latency_ms=None, detail=str(e)[:200] if include_details else "Check failed")


def database(include_details: bool = False) -> dict:
    def f():
        with SessionLocal() as db:
            db.execute(text("select 1"))
            n = db.scalar(select(func.count()).select_from(Hotspot))
            out = dict(detail=f"{settings().database_label}, {n:,} detections stored")
            if include_details and db.bind.dialect.name == "postgresql":
                out["detail"] += f", PostGIS {db.scalar(text('select extensions.postgis_lib_version()'))}"
            return out
    return _timed(f, include_details)


def supabase(include_details: bool = False) -> dict:
    s = settings()
    if not s.supabase_url:
        return dict(status="not_configured", latency_ms=None, detail="Not configured" if not include_details else "SUPABASE_URL is empty")

    def f():
        r = httpx.get(f"{s.supabase_url}/auth/v1/health", headers={"apikey": s.supabase_anon_key}, timeout=6)
        r.raise_for_status()
        return dict(detail="Auth service answered")
    return _timed(f, include_details)


_inference_cache: tuple[float, dict, dict] | None = None


def inference(include_details: bool = False) -> dict:
    global _inference_cache
    now = time.monotonic()
    if _inference_cache and now - _inference_cache[0] < 120:
        return _inference_cache[1] if include_details else _inference_cache[2]

    def f():
        predict.self_test()
        return dict(detail="Random Forest and XGBoost completed a test prediction")

    full = _timed(f, include_details=True)
    public = full if full["status"] == "online" else dict(status=full["status"], latency_ms=None, detail="Check failed")
    _inference_cache = (now, full, public)
    return full if include_details else public


@lru_cache(maxsize=1)
def _ec2_raw() -> dict:
    """Reads instance metadata (IMDSv2). Outside EC2 the address does not answer."""
    base = "http://169.254.169.254/latest"
    try:
        with httpx.Client(timeout=0.3, trust_env=False) as c:
            r = c.put(f"{base}/api/token", headers={"X-aws-ec2-metadata-token-ttl-seconds": "60"})
            r.raise_for_status()
            h = {"X-aws-ec2-metadata-token": r.text}
            d = c.get(f"{base}/dynamic/instance-identity/document", headers=h)
            d.raise_for_status()
            j = d.json()
            return dict(status="online", latency_ms=None, detail=f"{j['instanceId']}, {j['instanceType']}, {j['region']}")
    except Exception:
        return dict(status="not_configured", latency_ms=None, detail="This server does not run on EC2")


def ec2(include_details: bool = False) -> dict:
    res = _ec2_raw()
    if include_details or res["status"] != "online":
        return res
    return dict(status="online", latency_ms=None, detail="Running on AWS EC2")


def ingestion(include_details: bool = False) -> dict:
    s = settings()
    if not s.firms_map_key:
        return dict(status="not_configured", latency_ms=None, detail="FIRMS_MAP_KEY is empty. Stored detections come from the Colab export." if include_details else "Not configured")
    st = ingest.state
    if st["running"]:
        return dict(status="running", latency_ms=None, detail="Fetching detections")
    if st["last_error"]:
        return dict(status="degraded", latency_ms=None, detail=st["last_error"] if include_details else "Last run failed")
    return dict(status="online" if st["last_run"] else "waiting", latency_ms=None, detail=f"Last run {st['last_run']:%Y-%m-%d %H:%M} UTC" if st["last_run"] else "No run since the server started")


def services(include_details: bool = False) -> list[dict]:
    api_detail = f"Running since {started:%Y-%m-%d %H:%M} UTC" if include_details else "Service responding"
    jobs = [
        ("api", "Backend API", lambda: dict(status="online", latency_ms=None, detail=api_detail)),
        ("database", "Database", lambda: database(include_details)),
        ("supabase", "Supabase", lambda: supabase(include_details)),
        ("ec2", "AWS EC2 instance", lambda: ec2(include_details)),
        ("inference", "AI inference", lambda: inference(include_details)),
        ("ingestion", "Data ingestion", lambda: ingestion(include_details)),
        ("websocket", "WebSocket", lambda: dict(status="online", latency_ms=None, detail=f"{len(hub.clients)} connected")),
    ]
    with ThreadPoolExecutor(len(jobs)) as ex:
        return [dict(code=c, name=n, **r) for (c, n, _), r in zip(jobs, ex.map(lambda j: j[2](), jobs))]


def check_sources() -> None:
    """Contacts every enabled source with a check address and stores the answer."""
    with SessionLocal() as db:
        rows = db.scalars(select(DataSource).where(DataSource.is_enabled, DataSource.check_url.is_not(None))).all()

        def ping(u: str) -> str:
            try:
                with httpx.stream("GET", u, timeout=10, follow_redirects=True) as r:
                    return "online" if r.status_code < 500 else "offline"
            except httpx.HTTPError:
                return "offline"
        with ThreadPoolExecutor(6) as ex:
            res = list(ex.map(lambda r: ping(r.check_url), rows))
        changed = [f"{r.name.split(',')[0]} is {s}" for r, s in zip(rows, res) if r.last_status != s]
        for r, s in zip(rows, res):
            r.last_status, r.last_checked_at = s, datetime.now(timezone.utc)
        db.commit()
    if changed:
        bad = any("offline" in c for c in changed)
        record("data sources", ". ".join(changed), "warning" if bad else "info", "changed")
    hub.publish("data", dict(kind="sources"))
