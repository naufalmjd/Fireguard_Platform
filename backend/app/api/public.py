"""Read endpoints for the dashboard, maps and charts."""
import csv
import io
import json
from collections import defaultdict
from datetime import date, timedelta
from functools import lru_cache
from typing import Literal

import numpy as np
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy import and_, case, func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import downloads_on
from app.db.models import AiModel, DataSource
from app.db.models import EnvironmentalData as Env
from app.db.models import FirePrediction as Pred
from app.db.models import Hotspot, PredictionLog, Region
from app.db.models import VegetationData as Veg
from app.db.session import get_db
from app.services import predict, query
from app.services.predict import GROUP_OF, LEVELS
from app.services.query import HotspotFilter, hotspot_dict, iso

router = APIRouter()
r2 = lambda v, n=2: None if v is None else round(float(v), n)


# ---------- Overview ----------
@router.get("/overview", tags=["Overview"])
def overview(db: Session = Depends(get_db)):
    """Six indicators. Each one carries its own date, its previous value and its trend."""
    out = []
    burned = "VIIRS VNP64A1" if predict.sensor() == "VIIRS" else "MODIS MCD64A1"
    days = db.execute(select(Hotspot.acq_date, func.count()).group_by(Hotspot.acq_date).order_by(Hotspot.acq_date)).all()
    if days:
        last = days[-1][0]
        prev = dict(days).get(last - timedelta(days=1))
        hours = dict(db.execute(select(Hotspot.acq_hour, func.count()).where(Hotspot.acq_date == last).group_by(Hotspot.acq_hour)).all())
        out.append(dict(code="hotspots", label="Active fire hotspots", value=days[-1][1], previous=prev, unit="", decimals=0, period=str(last), previous_label="day before",
                        trend=[hours.get(h, 0) for h in range(24)], trend_label="Detections per hour, UTC", higher_is_worse=True,
                        help="VIIRS detections from NOAA-20 and NOAA-21 on the latest day in the database, with nominal or high confidence."))
    area = select(Pred.target_period, func.sum(case((Pred.risk_level >= 2, 1), else_=0)), func.avg(Pred.probability)).where(Pred.origin.in_(("evaluation", "forecast"))).group_by(Pred.target_period).order_by(Pred.target_period)
    p = db.execute(area).all()
    before = f"{p[-2][0]:%B %Y}" if len(p) > 1 and predict.add_months(p[-2][0], 1) != p[-1][0] else "month before"
    if p:
        t = p[-24:]
        out.append(dict(code="high_risk", label="High risk regions", value=int(p[-1][1]), previous=int(p[-2][1]) if len(p) > 1 else None, unit="cells", decimals=0, period=str(p[-1][0]), previous_label=before,
                        trend=[int(x[1]) for x in t], trend_label="Cells rated High or Very High, 24 months", higher_is_worse=True, help="Sample cells with a predicted risk of High or Very High. 600 cells are assessed worldwide."))
    b = db.execute(select(Env.period, func.sum(Env.burned_km2)).where(Env.burned_km2.is_not(None)).group_by(Env.period).order_by(Env.period)).all()
    if b:
        out.append(dict(code="burned", label="Estimated burned area", value=r2(b[-1][1], 0), previous=r2(b[-2][1], 0), unit="km²", decimals=0, period=str(b[-1][0]), previous_label="month before",
                        trend=[r2(x[1], 0) for x in b[-24:]], trend_label="Monthly burned area, 24 months", higher_is_worse=True, help=f"Burned vegetation mapped by {burned} inside the 600 sample cells. This is not a world total."))
    if p:
        out.append(dict(code="risk_index", label="Fire risk index", value=r2(100 * p[-1][2], 1), previous=r2(100 * p[-2][2], 1) if len(p) > 1 else None, unit="/ 100", decimals=1, period=str(p[-1][0]), previous_label=before,
                        trend=[r2(100 * x[2], 1) for x in p[-24:]], trend_label="Monthly index, 24 months", higher_is_worse=True, help="Mean Random Forest score across all sample cells, times 100. A higher value means more cells are likely to see fire in that month."))
    v = db.execute(select(Veg.period, func.avg(Veg.condition_index)).where(Veg.condition_index.is_not(None)).group_by(Veg.period).order_by(Veg.period)).all()
    if v:
        out.append(dict(code="vegetation", label="Vegetation health index", value=r2(v[-1][1], 1), previous=r2(v[-2][1], 1), unit="/ 100", decimals=1, period=str(v[-1][0]), previous_label="month before",
                        trend=[r2(x[1], 1) for x in v[-24:]], trend_label="Monthly mean, 24 months", higher_is_worse=False, help=f"Vegetation condition index from {predict.sensor()} NDVI. 0 equals the lowest and 100 the highest NDVI seen in that cell for that month since 2015."))
    s = db.scalars(select(DataSource).where(DataSource.is_enabled, DataSource.check_url.is_not(None))).all()
    up = sum(x.last_status == "online" for x in s)
    checked = [x.last_checked_at for x in s if x.last_checked_at]
    out.append(dict(code="sources", label="Data sources online", value=up if checked else None, previous=None, unit=f"of {len(s)}", decimals=0, period=iso(max(checked)) if checked else None, previous_label="", trend=[], trend_label="",
                    higher_is_worse=False, help="Sources that answered the latest connection check from this server."))
    return dict(kpis=out, last_update=iso(db.scalar(select(func.max(Hotspot.created_at)))), latest_detection=iso(db.scalar(select(func.max(Hotspot.acquired_at)))), forecast_period=str(p[-1][0]) if p else None, sensor=predict.sensor())


@router.get("/history", tags=["Overview"])
def history(region_id: int | None = None, db: Session = Depends(get_db)):
    """Monthly fire, weather and burned area for a region, plus the seasonal norm."""
    region, sub = query.cell_ids(db, region_id)
    s = select(Env.period, func.avg(Env.fire_density), func.sum(Env.burned_km2), func.avg(Env.temperature_max_c), func.avg(Env.relative_humidity), func.avg(Env.rainfall_mm), func.avg(Env.vpd_kpa),
               func.avg(Env.wind_speed_ms), func.sum(case((Env.is_anomaly, 1), else_=0)), func.count())
    s = (s if sub is None else s.where(Env.region_id.in_(sub))).group_by(Env.period).order_by(Env.period)
    rows = [dict(period=str(a), fire_density=r2(b), burned_km2=r2(c, 1), temperature_max_c=r2(d, 1), relative_humidity=r2(e, 1), rainfall_mm=r2(f, 1), vpd_kpa=r2(g), wind_speed_ms=r2(h), anomaly_share=r2(100 * n / m, 2))
            for a, b, c, d, e, f, g, h, n, m in db.execute(s)]
    return dict(region=region.name if region else "Global", rows=rows)


# ---------- Hotspots ----------
@router.get("/hotspots", tags=["Hotspots"])
def hotspots(f: HotspotFilter = Depends(), page: int = Query(1, ge=1), page_size: int = Query(25, ge=5, le=200),
             sort: Literal["id", "country", "acquired_at", "brightness_k", "frp_mw", "confidence", "risk_level", "satellite", "latitude"] = "frp_mw", order: Literal["asc", "desc"] = "desc", db: Session = Depends(get_db)):
    total = db.scalar(f.apply(select(func.count()).select_from(Hotspot)))
    col = Region.name if sort == "country" else getattr(Hotspot, sort)
    s = f.apply(select(Hotspot, Region.name, Region.iso3).join(Region, Region.id == Hotspot.country_id, isouter=True))
    s = s.order_by((col.desc() if order == "desc" else col.asc()).nulls_last(), Hotspot.id).offset((page - 1) * page_size).limit(page_size)
    return dict(total=total, page=page, page_size=page_size, items=[hotspot_dict(*x) for x in db.execute(s)])


@router.get("/hotspots/points", tags=["Hotspots"])
def points(f: HotspotFilter = Depends(), limit: int = Query(130000, ge=100, le=200000), db: Session = Depends(get_db)):
    """Compact rows for the map. When the limit cuts the list, the strongest detections stay."""
    total = db.scalar(f.apply(select(func.count()).select_from(Hotspot)))
    s = f.apply(select(Hotspot.id, Hotspot.longitude, Hotspot.latitude, Hotspot.frp_mw, Hotspot.risk_level, Hotspot.acq_date, Hotspot.acq_hour))
    if total > limit:
        s = s.order_by(Hotspot.frp_mw.desc()).limit(limit)
    start = db.scalar(f.apply(select(func.min(Hotspot.acq_date)))) if total else None
    return dict(total=total, start=str(start) if start else None, columns=["id", "longitude", "latitude", "frp_mw", "risk_level", "hour_from_start"],
                rows=[[a, b, c, None if d is None else round(d, 1), e, 24 * (g - start).days + h] for a, b, c, d, e, g, h in db.execute(s)])


@router.get("/hotspots/stats", tags=["Hotspots"])
def hotspot_stats(f: HotspotFilter = Depends(), db: Session = Depends(get_db)):
    a = lambda *c: f.apply(select(*c).select_from(Hotspot))
    n, frp, top, bright = db.execute(a(func.count(), func.sum(Hotspot.frp_mw), func.max(Hotspot.frp_mw), func.avg(Hotspot.brightness_k))).one()
    hours = defaultdict(lambda: [0] * 24)
    for d, h, c in db.execute(a(Hotspot.acq_date, Hotspot.acq_hour, func.count()).group_by(Hotspot.acq_date, Hotspot.acq_hour)):
        hours[str(d)][h] = c
    by = db.execute(a(Region.id, Region.name, Region.iso3, func.count(), func.sum(Hotspot.frp_mw)).join(Region, Region.id == Hotspot.country_id).group_by(Region.id, Region.name, Region.iso3).order_by(func.count().desc()).limit(15)).all()
    edges = [0, 5, 10, 25, 50, 100, 200, 500]
    k = case(*[(and_(Hotspot.frp_mw >= lo, *([Hotspot.frp_mw < hi] if hi else [])), i) for i, (lo, hi) in enumerate(zip(edges, edges[1:] + [None]))], else_=None)
    frpd = dict(db.execute(a(k, func.count()).group_by(k)).all())
    risk = dict(db.execute(a(Hotspot.risk_level, func.count()).group_by(Hotspot.risk_level)).all())
    return dict(total=n, frp_total=r2(frp, 0), frp_max=r2(top, 1), brightness_mean=r2(bright, 1), hourly={d: v for d, v in sorted(hours.items())},
                countries=[dict(id=i, name=x, iso3=z, count=c, frp=r2(w, 0)) for i, x, z, c, w in by],
                frp_distribution=[dict(label=f"{lo} to {hi}" if hi else f"{lo} or more", count=frpd.get(i, 0)) for i, (lo, hi) in enumerate(zip(edges, edges[1:] + [None]))],
                satellites={query.SAT.get(s, s): c for s, c in db.execute(a(Hotspot.satellite, func.count()).group_by(Hotspot.satellite))},
                confidence=dict(db.execute(a(Hotspot.confidence, func.count()).group_by(Hotspot.confidence)).all()),
                risk=[risk.get(i, 0) for i in range(4)], risk_not_assessed=risk.get(None, 0))


@router.get("/hotspots/export", tags=["Hotspots"], dependencies=[Depends(downloads_on)])
def export(f: HotspotFilter = Depends(), format: Literal["csv", "geojson"] = "csv", db: Session = Depends(get_db)):
    s = f.apply(select(Hotspot, Region.name, Region.iso3).join(Region, Region.id == Hotspot.country_id, isouter=True)).order_by(Hotspot.acquired_at, Hotspot.id)
    rows = (hotspot_dict(*x) for x in db.execute(s.execution_options(yield_per=2000)))
    cols = ["code", "country", "iso3", "latitude", "longitude", "acquired_at", "brightness_k", "frp_mw", "confidence", "satellite", "sensor", "is_day", "cluster_id", "risk"]

    def as_csv():
        b = io.StringIO()
        w = csv.writer(b)
        w.writerow(cols)
        for i, r in enumerate(rows):
            w.writerow([r[c] for c in cols])
            if i % 1000 == 0:
                yield b.getvalue()
                b.seek(0)
                b.truncate()
        yield b.getvalue()

    def as_geojson():
        yield '{"type":"FeatureCollection","features":['
        for i, r in enumerate(rows):
            g = dict(type="Feature", geometry=dict(type="Point", coordinates=[r["longitude"], r["latitude"]]), properties={c: r[c] for c in cols if c not in ("latitude", "longitude")})
            yield ("," if i else "") + json.dumps(g)
        yield "]}"
    kind = dict(csv=(as_csv, "text/csv"), geojson=(as_geojson, "application/geo+json"))[format]
    return StreamingResponse(kind[0](), media_type=kind[1], headers={"Content-Disposition": f'attachment; filename="fireguard_hotspots.{format}"'})


@router.get("/hotspots/{hotspot_id}", tags=["Hotspots"])
def hotspot(hotspot_id: int, db: Session = Depends(get_db)):
    x = db.execute(select(Hotspot, Region.name, Region.iso3).join(Region, Region.id == Hotspot.country_id, isouter=True).where(Hotspot.id == hotspot_id)).first()
    if x is None:
        raise HTTPException(404, "Hotspot not found.")
    return hotspot_dict(*x)


# ---------- Clusters and anomalies ----------
@router.get("/clusters", tags=["Hotspot intelligence"])
def clusters(limit: int = Query(300, ge=1, le=3000), world_id: int | None = None, db: Session = Depends(get_db)):
    """Stored DBSCAN clusters, strongest first."""
    s = select(Hotspot.cluster_id, func.count(), func.sum(Hotspot.frp_mw), func.max(Hotspot.frp_mw), func.avg(Hotspot.latitude), func.avg(Hotspot.longitude), func.min(Hotspot.latitude), func.max(Hotspot.latitude),
               func.min(Hotspot.longitude), func.max(Hotspot.longitude), func.min(Hotspot.acquired_at), func.max(Hotspot.acquired_at), func.max(Hotspot.country_id)).where(Hotspot.cluster_id.is_not(None))
    if world_id:
        s = s.where(Hotspot.country_id.in_(select(Region.id).where(Region.parent_id == world_id)))
    rows = db.execute(s.group_by(Hotspot.cluster_id).order_by(func.sum(Hotspot.frp_mw).desc())).all()
    names = dict(db.execute(select(Region.id, Region.name).where(Region.kind == "country")).all())
    total = db.scalar(select(func.count()).select_from(Hotspot))
    m = db.scalar(select(AiModel.evaluation).where(AiModel.code == "dbscan")) or {}
    items = []
    for c, n, f, t, la, lo, a, b, w, e, s0, s1, cid in rows[:limit]:
        # Footprint of the bounding box, at least one VIIRS pixel on each side.
        h = max(0.375, 111.2 * (b - a))
        k = max(0.375, 111.2 * (e - w) * float(np.cos(np.radians(la))))
        items.append(dict(id=c, detections=n, frp_total=r2(f, 0), frp_max=r2(t, 1), latitude=r2(la, 4), longitude=r2(lo, 4), extent_km=r2(float(np.hypot(h, k)), 1), density=r2(n / (h * k), 2), country=names.get(cid), first=str(s0), last=str(s1)))
    return dict(total=len(rows), clustered=sum(r[1] for r in rows), detections=total, parameters={k: m.get(k) for k in ("eps_km", "min_samples")}, sizes=[r[1] for r in rows], items=items)


@router.get("/anomalies", tags=["Hotspot intelligence"])
def anomalies(limit: int = Query(100, ge=1, le=1000), db: Session = Depends(get_db)):
    last = query.latest_period(db, Env.fire_density)
    P = Region.__table__.alias("p")
    s = select(Env, Region, P.c.name).join(Region, Region.id == Env.region_id).join(P, P.c.id == Region.parent_id).where(Env.is_anomaly).order_by(Env.period.desc(), Env.anomaly_score.desc()).limit(limit)
    return dict(latest_period=str(last), items=[dict(region_id=c.id, country=n, latitude=c.latitude, longitude=c.longitude, period=str(e.period), score=r2(e.anomaly_score, 3), fire_pixels=r2(e.fire_pixels, 0), fire_density=r2(e.fire_density, 1),
                                                 vpd_kpa=r2(e.vpd_kpa), burned_km2=r2(e.burned_km2, 1)) for e, c, n in db.execute(s)])


# ---------- Regions and risk ----------
@router.get("/regions", tags=["Regions"])
def regions(db: Session = Depends(get_db)):
    n = dict(db.execute(select(Region.parent_id, func.count()).where(Region.kind == "cell").group_by(Region.parent_id)).all())
    rows = db.scalars(select(Region).where(Region.kind != "cell").order_by(Region.name)).all()
    return dict(world=[dict(id=r.id, name=r.name) for r in rows if r.kind == "world"], countries=[dict(id=r.id, name=r.name, iso3=r.iso3, world_id=r.parent_id, cells=n.get(r.id, 0)) for r in rows if r.kind == "country"])


@router.get("/regions/boundaries", tags=["Regions"])
def boundaries():
    return FileResponse(settings().artifacts_dir / "countries.geojson", media_type="application/geo+json", headers={"Cache-Control": "public, max-age=86400"})


@router.get("/cells", tags=["Regions"])
def cells(region_id: int | None = None, db: Session = Depends(get_db)):
    return dict(forecast_period=str(query.forecast_period(db)), climate_period=str(query.latest_period(db, Env.temperature_c)), vegetation_period=str(query.latest_period(db, Veg.ndvi)), burned_period=str(query.latest_period(db, Env.burned_km2)),
                items=query.cells_table(db, region_id))


@router.get("/cells/{cell_id}", tags=["Regions"])
def cell(cell_id: int, db: Session = Depends(get_db)):
    c = query.cells_table(db, cell_id)
    if not c or db.get(Region, cell_id).kind != "cell":
        raise HTTPException(404, "Cell not found.")
    e = db.execute(select(Env.period, Env.fire_density, Env.burned_km2, Env.rainfall_mm, Env.vpd_kpa, Env.temperature_max_c, Env.relative_humidity, Env.wind_speed_ms, Env.is_anomaly, Veg.ndvi)
                   .join(Veg, and_(Veg.region_id == Env.region_id, Veg.period == Env.period), isouter=True).where(Env.region_id == cell_id).order_by(Env.period)).all()
    k = ("period", "fire_density", "burned_km2", "rainfall_mm", "vpd_kpa", "temperature_max_c", "relative_humidity", "wind_speed_ms", "is_anomaly", "ndvi")
    p = db.execute(select(Pred.target_period, Pred.probability, Pred.expected_density, Pred.actual_density, Pred.risk_level, Pred.origin).where(Pred.region_id == cell_id, Pred.origin != "on_demand").order_by(Pred.target_period)).all()
    x = db.scalar(select(Env.features).where(Env.region_id == cell_id, Env.features.is_not(None)).order_by(Env.period.desc()).limit(1))
    try:
        res = predict.predict(x) if x else None
    except (predict.ModelUnavailable, ValueError):
        res = None
    return dict(cell=c[0], factors=res["factors"] if res else None, confidence=res["confidence"] if res else None, history=[{a: (str(v) if a == "period" else v if isinstance(v, bool) else r2(v, 3)) for a, v in zip(k, x)} for x in e],
                predictions=[dict(period=str(a), probability=r2(b, 3), expected=r2(c_, 2), actual=r2(d, 2), risk_level=f, origin=g) for a, b, c_, d, f, g in p])


@router.get("/forecast", tags=["Prediction"])
def forecast(region_id: int | None = None, db: Session = Depends(get_db)):
    """Predicted against observed fire, month by month, ending with the current forecast."""
    region, sub = query.cell_ids(db, region_id)
    s = select(Pred.target_period, func.avg(Pred.expected_density), func.avg(Pred.lstm_density), func.avg(Pred.actual_density), func.avg(Pred.probability),
               *[func.sum(case((Pred.risk_level == i, 1), else_=0)) for i in range(4)], func.max(Pred.origin)).where(Pred.origin.in_(("evaluation", "forecast")))
    s = (s if sub is None else s.where(Pred.region_id.in_(sub))).group_by(Pred.target_period).order_by(Pred.target_period)
    return dict(region=region.name if region else "Global", rows=[dict(period=str(a), xgboost=r2(b), lstm=r2(c), observed=r2(d), probability=r2(e, 4), levels=[int(x) for x in lv], origin=o) for a, b, c, d, e, *lv, o in db.execute(s)],
                horizons=[dict(code="24h", label="24 hours", available=False), dict(code="3d", label="3 days", available=False), dict(code="7d", label="7 days", available=False), dict(code="1_month", label="Next month" if predict.lead() == 1 else f"{predict.lead()} months ahead", available=True)],
                horizon_note=f"The trained models use monthly data, so they only predict {'one month' if predict.lead() == 1 else str(predict.lead()) + ' months'} ahead. The 24 hour, 3 day and 7 day horizons need models trained on daily data.")


# ---------- Vegetation ----------
@router.get("/vegetation", tags=["Vegetation"])
def vegetation(region_id: int | None = None, db: Session = Depends(get_db)):
    region, sub = query.cell_ids(db, region_id)
    s = select(Veg.period, func.avg(Veg.ndvi), func.avg(Veg.ndvi_anomaly), func.avg(Veg.condition_index))
    s = (s if sub is None else s.where(Veg.region_id.in_(sub))).group_by(Veg.period).order_by(Veg.period)
    last = query.latest_period(db, Veg.ndvi)
    C, W = Region.__table__.alias("c"), Region.__table__.alias("w")
    cmp = db.execute(select(W.c.name, func.avg(Veg.ndvi), func.avg(Veg.ndvi_anomaly), func.avg(Veg.condition_index), func.count()).select_from(Veg).join(Region, Region.id == Veg.region_id).join(C, C.c.id == Region.parent_id)
                     .join(W, W.c.id == C.c.parent_id).where(Veg.period == last).group_by(W.c.name).order_by(W.c.name)).all()
    return dict(region=region.name if region else "Global", period=str(last), evi_available=bool(db.scalar(select(func.count()).select_from(Veg).where(Veg.evi.is_not(None)))),
                history=[dict(period=str(a), ndvi=r2(b, 3), anomaly=r2(c, 2), condition=r2(d, 1)) for a, b, c, d in db.execute(s)],
                regions=[dict(name=a, ndvi=r2(b, 3), anomaly=r2(c, 2), condition=r2(d, 1), cells=n) for a, b, c, d, n in cmp])


# ---------- Models ----------
@lru_cache
def _importance() -> dict:
    d = json.loads((settings().artifacts_dir / "metrics" / "feature_importance.json").read_text(encoding="utf-8"))
    g = defaultdict(float)
    for v in d["values"]:
        g[GROUP_OF[v["feature"]]] += max(0, v["mean"])
    return dict(method=d["method"], rows=d["rows"], features=sorted(d["values"], key=lambda v: -v["mean"]), groups=[dict(name=k, value=round(v, 5)) for k, v in sorted(g.items(), key=lambda x: -x[1])])


@router.get("/models", tags=["AI models"])
def models(db: Session = Depends(get_db)):
    out = []
    for m in db.scalars(select(AiModel).order_by(AiModel.id)).unique():
        out.append(dict(code=m.code, name=m.name, task=m.task, version=m.version, status=m.status, dataset=m.dataset, trained_at=iso(m.trained_at), notes=m.notes, evaluation=m.evaluation,
                        metrics={x.metric: x.value for x in m.metrics if x.subject == "model"}, baseline={x.metric: x.value for x in m.metrics if x.subject == "baseline"}))
    return dict(models=out, importance=_importance())


@router.get("/models/cnn/samples", tags=["AI models"])
def cnn_samples():
    return FileResponse(settings().artifacts_dir / "images" / "cnn_samples.png")


@router.get("/predictions/history", tags=["Prediction"])
def prediction_history(limit: int = Query(50, ge=1, le=200), db: Session = Depends(get_db)):
    s = select(PredictionLog, Region.name, Region.latitude, Region.longitude, Pred.probability, Pred.risk_level).join(Region, Region.id == PredictionLog.region_id, isouter=True).join(Pred, Pred.id == PredictionLog.prediction_id, isouter=True)
    return [dict(id=g.id, requested_at=iso(g.requested_at), region=n, latitude=a, longitude=b, status=g.status, duration_ms=r2(g.duration_ms, 0), message=g.message, probability=r2(p, 4), risk=None if l is None else LEVELS[l])
            for g, n, a, b, p, l in db.execute(s.order_by(PredictionLog.id.desc()).limit(limit))]


@router.get("/sources", tags=["System"])
def sources(db: Session = Depends(get_db)):
    return [dict(id=x.id, code=x.code, name=x.name, provider=x.provider, access_method=x.access_method, license=x.license, doi=x.doi, notes=x.notes, is_enabled=x.is_enabled, last_data_at=str(x.last_data_at) if x.last_data_at else None,
                 last_checked_at=iso(x.last_checked_at), last_status=x.last_status if x.check_url else "not_checked") for x in db.scalars(select(DataSource).order_by(DataSource.name))]
