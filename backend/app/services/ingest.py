"""Pulls new detections from the FIRMS Area API, removes duplicates and refreshes clusters."""
import io
import threading
import time
from datetime import date, datetime, timedelta, timezone

import httpx
import numpy as np
import pandas as pd
from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from app.core.config import settings
from app.core.events import hub, record
from app.db.models import AiModel, DataSource, FirePrediction, Hotspot, Region
from app.db.session import SessionLocal
from app.services import geo, predict

PRODUCTS = ("VIIRS_NOAA20_NRT", "VIIRS_NOAA21_NRT")
URL = "https://firms.modaps.eosdis.nasa.gov/api/area/csv/{key}/{product}/-180,-90,180,90/{days}"
state: dict = dict(running=False, last_run=None, last_result=None, last_error=None)
_lock = threading.Lock()


def parse(text: str) -> pd.DataFrame:
    if not text.lstrip().lower().startswith("latitude"):
        raise ValueError(f"FIRMS rejected the request: {text.strip()[:120]}")
    d = pd.read_csv(io.StringIO(text), dtype={"acq_time": str, "confidence": str})
    conf = d.confidence.str.lower().map({"n": "nominal", "h": "high", "nominal": "nominal", "high": "high"})
    t = pd.to_datetime(d.acq_date + d.acq_time.str.zfill(4), format="%Y-%m-%d%H%M", utc=True)
    out = pd.DataFrame(dict(latitude=d.latitude.astype(float), longitude=d.longitude.astype(float), acquired_at=t, brightness_k=pd.to_numeric(d.bright_ti4, errors="coerce"),
                            frp_mw=pd.to_numeric(d.frp, errors="coerce"), confidence=conf, satellite=d.satellite, is_day=d.daynight.eq("D")))
    out["satellite"] = out.satellite.replace({"1": "N20", "J1": "N20", "J2": "N21", "2": "N21"})
    out = out[conf.notna() & out.latitude.between(-90, 90) & out.longitude.between(-180, 180)]
    out["acq_date"], out["acq_hour"] = out.acquired_at.dt.date, out.acquired_at.dt.hour
    return out.drop_duplicates(["satellite", "latitude", "longitude", "acq_date", "acq_hour"])


def _fetch(product: str, days: int) -> pd.DataFrame:
    key = settings().firms_map_key
    error = ""
    for k in range(4):
        try:
            r = httpx.get(URL.format(key=key, product=product, days=days), timeout=120)
            if r.status_code == 200:
                return parse(r.text)
            error = f"HTTP {r.status_code}: {r.text[:100]}"
            if r.status_code not in (429, 500, 502, 503, 504):
                break
        except httpx.HTTPError as e:
            error = type(e).__name__
        time.sleep(2 ** (k + 1))
    raise RuntimeError(error.replace(key, "***"))


def store(db, d: pd.DataFrame) -> int:
    if d.empty:
        return 0
    src = db.scalar(select(DataSource.id).where(DataSource.code == "firms_api"))
    country = dict(db.execute(select(Region.iso3, Region.id).where(Region.kind == "country")).all())
    cell = dict(db.execute(select(Region.code, Region.id).where(Region.kind == "cell")).all())
    level = latest_levels(db)
    iso = geo.country_codes(d.longitude.to_numpy(), d.latitude.to_numpy())
    rows = []
    for r, i in zip(d.itertuples(), iso):
        c = cell.get(geo.cell_code(r.longitude, r.latitude))
        rows.append(dict(source_id=src, country_id=country.get(i), cell_id=c, latitude=r.latitude, longitude=r.longitude, acquired_at=r.acquired_at.to_pydatetime(),
                         acq_date=r.acq_date, acq_hour=int(r.acq_hour), brightness_k=None if pd.isna(r.brightness_k) else r.brightness_k,
                         frp_mw=None if pd.isna(r.frp_mw) else r.frp_mw, confidence=r.confidence, satellite=r.satellite, is_day=bool(r.is_day), risk_level=level.get(c)))
    ins = pg_insert if db.bind.dialect.name == "postgresql" else sqlite_insert
    before = db.scalar(select(func.count()).select_from(Hotspot))
    for i in range(0, len(rows), 1000):
        db.execute(ins(Hotspot).values(rows[i:i + 1000] if db.bind.dialect.name == "postgresql" else rows[i:i + 1000]).on_conflict_do_nothing())
    return db.scalar(select(func.count()).select_from(Hotspot)) - before


def latest_levels(db) -> dict[int, int]:
    t = db.scalar(select(func.max(FirePrediction.target_period)).where(FirePrediction.origin == "forecast"))
    return dict(db.execute(select(FirePrediction.region_id, FirePrediction.risk_level).where(FirePrediction.origin == "forecast", FirePrediction.target_period == t)).all())


def refresh_clusters(db) -> int:
    """Clusters the two most recent days with the parameters selected in the notebook.

    Only rows whose cluster changes are written, in batches. Rewriting the whole table in one
    statement gets slower as detections accumulate and ends in a database statement timeout.
    """
    par = db.scalar(select(AiModel.evaluation).where(AiModel.code == "dbscan")) or dict(eps_km=5, min_samples=10)
    last = db.scalar(select(func.max(Hotspot.acq_date)))
    start = last - timedelta(days=1)
    q = db.execute(select(Hotspot.id, Hotspot.latitude, Hotspot.longitude, Hotspot.cluster_id).where(Hotspot.acq_date >= start).order_by(Hotspot.id)).all()
    a = np.array([(x[1], x[2]) for x in q], dtype=float)
    lab = predict.cluster(a[:, 0], a[:, 1], par["eps_km"], par["min_samples"])
    old = db.scalars(select(Hotspot.id).where(Hotspot.acq_date < start, Hotspot.cluster_id.is_not(None))).all()
    change = [dict(id=i, cluster_id=None) for i in old]
    for x, c in zip(q, lab):
        new = int(c) if c >= 0 else None
        if new != x[3]:
            change.append(dict(id=x[0], cluster_id=new))
    for i in range(0, len(change), 5000):
        db.execute(update(Hotspot), change[i:i + 5000])
    return int(lab.max() + 1) if len(lab) else 0


def run(days: int = 1) -> dict:
    s = settings()
    if not s.firms_map_key:
        raise RuntimeError("FIRMS_MAP_KEY is not set in backend/.env.")
    if not _lock.acquire(blocking=False):
        raise RuntimeError("An ingestion run is already in progress.")
    state["running"] = True
    hub.publish("ingestion", dict(running=True))
    try:
        found, failed = 0, []
        frames = []
        for p in PRODUCTS:
            try:
                frames.append(_fetch(p, days))
                found += len(frames[-1])
            except Exception as e:
                failed.append(f"{p}: {str(e)[:120]}")
        if not frames:
            raise RuntimeError("; ".join(failed))
        with SessionLocal() as db:
            new = sum(store(db, f) for f in frames)
            db.execute(delete(Hotspot).where(Hotspot.acq_date < date.today() - timedelta(days=s.hotspot_retention_days)))
            src = db.scalar(select(DataSource).where(DataSource.code == "firms_api"))
            src.last_data_at = db.scalar(select(func.max(Hotspot.acq_date)))
            db.commit()
            clusters = None
            if new:
                try:
                    clusters = refresh_clusters(db)
                    db.commit()
                except predict.ModelUnavailable as e:
                    failed.append(str(e))
        state.update(last_run=datetime.now(timezone.utc), last_result=dict(found=found, new=new, clusters=clusters), last_error="; ".join(failed) or None)
        record("ingestion", f"FIRMS returned {found} detections, {new} new" + (f". Problems: {'; '.join(failed)}" if failed else ""), "warning" if failed else "info", "partial" if failed else "ok")
        hub.publish("data", dict(kind="hotspots", new=new))
        return state["last_result"]
    except Exception as e:
        state.update(last_run=datetime.now(timezone.utc), last_error=str(e)[:300])
        record("ingestion", f"Ingestion failed: {e}", "error", "failed")
        raise
    finally:
        state["running"] = False
        _lock.release()
        hub.publish("ingestion", dict(running=False))