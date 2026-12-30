"""Shared database queries."""
import re
from dataclasses import dataclass, field
from datetime import date, datetime, timezone

from fastapi import HTTPException, Query
from sqlalchemy import Select, and_, func, or_, select
from sqlalchemy.orm import Session, aliased

from app.db.models import EnvironmentalData as Env
from app.db.models import FirePrediction as Pred
from app.db.models import Hotspot, Region
from app.db.models import VegetationData as Veg
from app.services.predict import LEVELS

Country = aliased(Region)
World = aliased(Region)
SAT = {"N20": "NOAA-20", "N21": "NOAA-21", "N": "Suomi NPP"}
INTENSITY = {"low": (None, 10), "medium": (10, 50), "high": (50, 200), "extreme": (200, None)}


def iso(d: datetime | None) -> str | None:
    if d is None:
        return None
    return (d.replace(tzinfo=timezone.utc) if d.tzinfo is None else d.astimezone(timezone.utc)).isoformat()


def hotspot_code(sat: str, day: date, id_: int) -> str:
    return f"{sat}-{day:%Y%m%d}-{id_:06d}"


@dataclass
class HotspotFilter:
    """Query parameters shared by the table, the map, the charts and the exports."""
    date_from: date | None = None
    date_to: date | None = None
    country_id: int | None = None
    world_id: int | None = None
    satellite: str | None = Query(None, pattern="^(N20|N21|N)$")
    confidence: str | None = Query(None, pattern="^(nominal|high|nominal_high)$")
    risk: list[int] = Query(default=[])
    intensity: list[str] = Query(default=[])
    cluster_id: int | None = None
    daynight: str | None = Query(None, pattern="^(day|night)$")
    q: str | None = Query(None, max_length=80)

    def apply(self, s: Select) -> Select:
        c = []
        if self.date_from: c.append(Hotspot.acq_date >= self.date_from)
        if self.date_to: c.append(Hotspot.acq_date <= self.date_to)
        if self.country_id: c.append(Hotspot.country_id == self.country_id)
        if self.world_id: c.append(Hotspot.country_id.in_(select(Region.id).where(Region.parent_id == self.world_id, Region.kind == "country")))
        if self.satellite: c.append(Hotspot.satellite == self.satellite)
        if self.confidence: c.append(Hotspot.confidence == self.confidence)
        if self.cluster_id is not None: c.append(Hotspot.cluster_id == self.cluster_id)
        if self.daynight: c.append(Hotspot.is_day == (self.daynight == "day"))
        if self.risk: c.append(Hotspot.risk_level.in_([r for r in self.risk if 0 <= r <= 3]))
        if self.intensity:
            parts = []
            for i in self.intensity:
                if i not in INTENSITY:
                    raise HTTPException(422, f"Unknown intensity: {i}")
                lo, hi = INTENSITY[i]
                parts.append(and_(*([Hotspot.frp_mw >= lo] if lo is not None else []), *([Hotspot.frp_mw < hi] if hi is not None else [])))
            c.append(or_(*parts))
        if self.q and self.q.strip():
            c.append(self._search(self.q.strip()))
        return s.where(*c)

    @staticmethod
    def _search(q: str):
        m = re.fullmatch(r"(?:(?:N20|N21|N)-\d{8}-)?0*(\d{1,9})", q, re.I)
        if m:
            return Hotspot.id == int(m[1])
        m = re.fullmatch(r"(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)", q)
        if m:
            la, lo = float(m[1]), float(m[2])
            return and_(Hotspot.latitude.between(la - 0.5, la + 0.5), Hotspot.longitude.between(lo - 0.5, lo + 0.5))
        safe = q.lower().replace("\\", "").replace("%", "").replace("_", "")
        return Hotspot.country_id.in_(select(Region.id).where(Region.kind == "country", func.lower(Region.name).like(f"%{safe}%")))


def hotspot_dict(h: Hotspot, country: str | None, code: str | None) -> dict:
    return dict(id=h.id, code=hotspot_code(h.satellite, h.acq_date, h.id), country=country, iso3=code, latitude=h.latitude, longitude=h.longitude,
                acquired_at=iso(h.acquired_at), brightness_k=h.brightness_k, frp_mw=h.frp_mw, confidence=h.confidence, satellite=SAT.get(h.satellite, h.satellite),
                sensor="VIIRS 375 m", is_day=h.is_day, cluster_id=h.cluster_id, risk_level=h.risk_level, risk=None if h.risk_level is None else LEVELS[h.risk_level], cell_id=h.cell_id)


def cell_ids(db: Session, region_id: int | None):
    """Cells inside a world region or country, or the cell itself. None means every cell."""
    if region_id is None:
        return None, None
    r = db.get(Region, region_id)
    if r is None:
        raise HTTPException(404, "Region not found.")
    if r.kind == "cell":
        return r, select(Region.id).where(Region.id == r.id)
    if r.kind == "country":
        return r, select(Region.id).where(Region.kind == "cell", Region.parent_id == r.id)
    c = select(Region.id).where(Region.kind == "country", Region.parent_id == r.id)
    return r, select(Region.id).where(Region.kind == "cell", Region.parent_id.in_(c))


def latest_period(db: Session, column) -> date | None:
    model = column.class_
    return db.scalar(select(func.max(model.period)).where(column.is_not(None)))


def forecast_period(db: Session) -> date | None:
    return db.scalar(select(func.max(Pred.target_period)).where(Pred.origin == "forecast"))


def cells_table(db: Session, region_id: int | None = None) -> list[dict]:
    """Every sample cell with its forecast and its latest conditions."""
    _, sub = cell_ids(db, region_id)
    pe, pv, pf = latest_period(db, Env.temperature_c), latest_period(db, Veg.ndvi), forecast_period(db)
    pb = latest_period(db, Env.burned_km2)
    b = aliased(Env)
    s = (select(Region, Country.name, Country.id, World.name, Env, Veg, Pred, b.burned_km2)
         .join(Country, Region.parent_id == Country.id).join(World, Country.parent_id == World.id, isouter=True)
         .join(Env, and_(Env.region_id == Region.id, Env.period == pe), isouter=True).join(Veg, and_(Veg.region_id == Region.id, Veg.period == pv), isouter=True)
         .join(Pred, and_(Pred.region_id == Region.id, Pred.origin == "forecast", Pred.target_period == pf), isouter=True)
         .join(b, and_(b.region_id == Region.id, b.period == pb), isouter=True).where(Region.kind == "cell"))
    if sub is not None:
        s = s.where(Region.id.in_(sub))
    r1 = lambda v, n=2: None if v is None else round(v, n)
    out = []
    for c, cn, cid, wn, e, v, p, bk in db.execute(s):
        out.append(dict(
            id=c.id, code=c.code, country=cn, country_id=cid, world=wn, latitude=c.latitude, longitude=c.longitude, population=r1(c.population, 0), vegetation_km2=r1(c.vegetation_km2, 0),
            forest_fraction=r1(c.forest_fraction), burned_km2=r1(bk), probability=r1(p.probability, 4) if p else None, expected_density=r1(p.expected_density) if p else None,
            risk_level=p.risk_level if p else None, temperature_c=r1(e.temperature_c, 1) if e else None, relative_humidity=r1(e.relative_humidity, 1) if e else None,
            wind_speed_ms=r1(e.wind_speed_ms) if e else None, rainfall_mm=r1(e.rainfall_mm, 1) if e else None, vpd_kpa=r1(e.vpd_kpa) if e else None,
            fire_pixels=r1(e.fire_pixels, 0) if e else None, is_anomaly=bool(e.is_anomaly) if e else False, ndvi=r1(v.ndvi, 3) if v else None,
            ndvi_anomaly=r1(v.ndvi_anomaly) if v else None, condition_index=r1(v.condition_index, 1) if v else None))
    return sorted(out, key=lambda x: -(x["expected_density"] or 0))
