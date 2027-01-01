"""Accounts, on-demand analysis, reports and administration."""
import re
import time
from datetime import datetime, timezone

import httpx
import numpy as np
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from fastapi.responses import Response
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.events import hub, record
from app.core.security import accounts_on, bearer, downloads_on, hash_password, issue_token, limit_attempts, optional_user, require, verify_password
from app.db.models import AiModel, DataSource
from app.db.models import EnvironmentalData as Env
from app.db.models import FirePrediction as Pred
from app.db.models import Hotspot, PredictionLog, Region, Report, Role, SystemLog, User
from app.db.session import get_db
from app.schemas import ClusterRequest, IngestRequest, Login, NewUser, PredictionRequest, ReportRequest, SourceUpdate, UserUpdate
from app.services import health, ingest, predict, query, report
from app.services.query import iso

router = APIRouter()


def _user(u: User) -> dict:
    return dict(id=u.id, email=u.email, full_name=u.full_name, role=u.role.name, is_active=u.is_active, created_at=iso(u.created_at))


# ---------- Accounts ----------
def _storage_headers() -> dict:
    """New Supabase keys (sb_secret_...) go only in apikey. Older keys are JWTs and also need the bearer header."""
    k = settings().supabase_service_role_key
    return {"apikey": k} | ({"Authorization": f"Bearer {k}"} if k.startswith("eyJ") else {})


@router.get("/auth/config", tags=["Accounts"])
def auth_config():
    s = settings()
    sb = s.auth_mode == "supabase"
    return dict(mode=s.auth_mode, accounts=s.accounts_enabled, downloads=s.downloads_enabled, supabase_url=s.supabase_url if sb and s.accounts_enabled else None, supabase_anon_key=s.supabase_anon_key if sb and s.accounts_enabled else None)


@router.post("/auth/login", tags=["Accounts"], dependencies=[Depends(accounts_on)])
def login(body: Login, request: Request, db: Session = Depends(get_db)):
    if settings().auth_mode != "local":
        raise HTTPException(400, "This server uses Supabase Auth.")
    limit_attempts(request)
    u = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if u is None or not u.is_active or not verify_password(body.password, u.password_hash):
        record("auth", "Sign-in rejected", "warning", "rejected")
        raise HTTPException(401, "Email or password is not correct.")
    record("auth", f"{u.role.name.title()} signed in")
    return dict(token=issue_token(u), user=_user(u))


@router.get("/auth/me", tags=["Accounts"])
def me(u: User = Depends(require("viewer"))):
    return _user(u)


@router.get("/users", tags=["Administration"])
def users(_: User = Depends(require("admin")), db: Session = Depends(get_db)):
    return [_user(u) for u in db.scalars(select(User).order_by(User.created_at))]


@router.post("/users", tags=["Administration"], status_code=201)
def create_user(body: NewUser, admin: User = Depends(require("admin")), db: Session = Depends(get_db)):
    if settings().auth_mode != "local":
        raise HTTPException(400, "Invite users from the Supabase dashboard. They appear here after their first sign-in.")
    if db.scalar(select(User).where(User.email == body.email.lower())):
        raise HTTPException(409, "An account with this email already exists.")
    u = User(email=body.email.lower(), full_name=body.full_name, password_hash=hash_password(body.password), role_id=db.scalar(select(Role.id).where(Role.name == body.role)))
    db.add(u)
    db.commit()
    db.refresh(u)
    record("accounts", f"Account created with role {body.role}")
    return _user(u)


@router.patch("/users/{user_id}", tags=["Administration"])
def update_user(user_id: str, body: UserUpdate, admin: User = Depends(require("admin")), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if u is None:
        raise HTTPException(404, "User not found.")
    if u.id == admin.id:
        raise HTTPException(400, "You cannot change your own role or status.")
    if body.role:
        u.role_id = db.scalar(select(Role.id).where(Role.name == body.role))
    if body.is_active is not None:
        u.is_active = body.is_active
    db.commit()
    db.refresh(u)
    record("accounts", "Account updated")
    return _user(u)


# ---------- Analysis ----------
@router.post("/predictions", tags=["Prediction"])
def create_prediction(body: PredictionRequest, user: User = Depends(require("analyst")), db: Session = Depends(get_db)):
    """Validates the request, loads the stored inputs, runs both models, stores the result and returns it."""
    t = time.perf_counter()
    r = db.get(Region, body.region_id)

    def log(status: str, message: str = "", pid: int | None = None) -> float:
        ms = 1000 * (time.perf_counter() - t)
        db.add(PredictionLog(prediction_id=pid, region_id=r.id if r else None, user_id=user.id, status=status, duration_ms=ms, message=message))
        db.commit()
        return ms
    if r is None or r.kind != "cell":
        raise HTTPException(404, "Choose one of the sample cells.")
    if body.horizon != "1_month":
        log("rejected", f"No model for horizon {body.horizon}")
        raise HTTPException(422, "No model has been trained for this horizon. Only the monthly forecast is available.")
    env = db.scalar(select(Env).where(Env.region_id == r.id, Env.features.is_not(None)).order_by(Env.period.desc()).limit(1))
    if env is None or not env.features:
        log("no_data", "No model inputs stored")
        raise HTTPException(409, "No model inputs are stored for this cell.")
    try:
        res = predict.predict(env.features)
    except ValueError as e:
        log("no_data", str(e))
        raise HTTPException(409, str(e)) from e
    except Exception as e:
        log("failed", str(e)[:300])
        record("inference", f"Prediction failed: {e}", "error", "failed")
        raise HTTPException(503, "The prediction service is not available. The latest stored forecast is still shown.") from e
    target = predict.add_months(env.period, predict.lead())
    p = Pred(region_id=r.id, model_id=db.scalar(select(AiModel.id).where(AiModel.code == "xgboost")), origin="on_demand", target_period=target, probability=res["probability"], expected_density=res["expected_density"], risk_level=res["risk_level"])
    db.add(p)
    db.flush()
    ms = log("completed", pid=p.id)
    hub.publish("prediction", dict(region_id=r.id, risk_level=res["risk_level"]))
    return dict(id=p.id, region_id=r.id, country=r.name, target_period=str(target), input_period=str(env.period), duration_ms=round(ms, 1), **res)


@router.post("/clusters/run", tags=["Hotspot intelligence"])
def run_clusters(body: ClusterRequest, _: User = Depends(require("analyst")), db: Session = Depends(get_db)):
    """Runs DBSCAN with custom parameters on each stored day. Nothing is overwritten."""
    days = [body.date] if body.date else db.scalars(select(Hotspot.acq_date).distinct().order_by(Hotspot.acq_date.desc()).limit(2)).all()[::-1]
    f = query.HotspotFilter(date_from=None, date_to=None, satellite=None, confidence=None, risk=[], intensity=[], q=None, daynight=None)
    if body.region_id:
        r = db.get(Region, body.region_id)
        if r is None or r.kind == "cell":
            raise HTTPException(404, "Choose a world region or a country.")
        setattr(f, "world_id" if r.kind == "world" else "country_id", r.id)
    out = []
    t = time.perf_counter()
    for d in days:
        a = np.array(db.execute(f.apply(select(Hotspot.latitude, Hotspot.longitude, Hotspot.frp_mw)).where(Hotspot.acq_date == d)).all(), dtype=float).reshape(-1, 3)
        try:
            lab = predict.cluster(a[:, 0], a[:, 1], body.eps_km, body.min_samples)
        except predict.ModelUnavailable as e:
            raise HTTPException(503, str(e)) from e
        k = lab >= 0
        n = np.bincount(lab[k]) if k.any() else np.array([], int)
        top = []
        for c in np.argsort(-n)[:200]:
            m = lab == c
            top.append(dict(detections=int(n[c]), latitude=round(float(a[m, 0].mean()), 3), longitude=round(float(a[m, 1].mean()), 3), frp_total=round(float(np.nansum(a[m, 2])))))
        out.append(dict(date=str(d), detections=len(a), clusters=len(n), clustered_share=round(float(k.mean()), 4) if len(a) else 0, median_size=float(np.median(n)) if len(n) else 0, largest=int(n.max()) if len(n) else 0, top=top))
    return dict(parameters=dict(eps_km=body.eps_km, min_samples=body.min_samples), duration_ms=round(1000 * (time.perf_counter() - t)), days=out)


# ---------- Reports ----------
def _report(r: Report, region: str | None) -> dict:
    return dict(id=r.id, title=r.title, region=region or "Global", format=r.format, period_start=str(r.period_start), period_end=str(r.period_end), size_bytes=r.size_bytes, created_at=iso(r.created_at), storage=r.storage)


@router.get("/reports", tags=["Reports"], dependencies=[Depends(downloads_on)])
def reports(_: User = Depends(require("analyst")), db: Session = Depends(get_db)):
    return [_report(*x) for x in db.execute(select(Report, Region.name).join(Region, Region.id == Report.region_id, isouter=True).order_by(Report.id.desc()).limit(100))]


@router.post("/reports", tags=["Reports"], status_code=201, dependencies=[Depends(downloads_on)])
def create_report(body: ReportRequest, user: User = Depends(require("analyst")), db: Session = Depends(get_db)):
    region = db.get(Region, body.region_id) if body.region_id else None
    if body.region_id and region is None:
        raise HTTPException(404, "Region not found.")
    data, mime = report.build(db, body.region_id, body.period_start, body.period_end, body.format)
    name = region.name if region else "Global"
    slug = re.sub(r"[^A-Za-z0-9]+", "-", name).strip("-").lower()
    s = settings()
    file = f"wildfire-report-{slug}-{body.period_start}-{body.period_end}-{int(time.time() * 1000)}.{body.format}"
    where = "local"
    if s.supabase_url and s.supabase_service_role_key:
        try:
            h = _storage_headers() | {"Content-Type": mime}
            httpx.post(f"{s.supabase_url}/storage/v1/object/{s.supabase_reports_bucket}/{file}", content=data, headers=h, timeout=60).raise_for_status()
            where = "supabase"
        except httpx.HTTPError as e:
            record("reports", f"Supabase Storage upload failed, file kept on the server: {type(e).__name__}", "warning", "fallback")
    if where == "local":
        d = s.storage_dir / "reports"
        d.mkdir(exist_ok=True)
        (d / file).write_bytes(data)
    r = Report(user_id=user.id, region_id=region.id if region else None, title=f"Wildfire report, {name}", format=body.format, period_start=body.period_start, period_end=body.period_end, file_name=file, storage=where, size_bytes=len(data))
    db.add(r)
    db.commit()
    record("reports", f"{body.format.upper()} report created for {name}")
    return _report(r, name)


@router.get("/reports/{report_id}/file", tags=["Reports"], dependencies=[Depends(downloads_on)])
def report_file(report_id: int, _: User = Depends(require("analyst")), db: Session = Depends(get_db)):
    r = db.get(Report, report_id)
    if r is None:
        raise HTTPException(404, "Report not found.")
    s = settings()
    if r.storage == "supabase":
        x = httpx.get(f"{s.supabase_url}/storage/v1/object/{s.supabase_reports_bucket}/{r.file_name}", headers=_storage_headers(), timeout=60)
        if x.status_code != 200:
            raise HTTPException(502, "Supabase Storage did not return the file.")
        data = x.content
    else:
        p = s.storage_dir / "reports" / r.file_name
        if not p.exists():
            raise HTTPException(410, "The file is no longer on the server. Create the report again.")
        data = p.read_bytes()
    mime = dict(pdf="application/pdf", csv="text/csv", geojson="application/geo+json")[r.format]
    return Response(data, media_type=mime, headers={"Content-Disposition": f'attachment; filename="{r.file_name}"'})


# ---------- System ----------
@router.get("/system/services", tags=["System"])
def services(cred: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)):
    s = settings()
    is_admin = False
    if cred is not None and s.accounts_enabled:
        try:
            u = optional_user(cred, db)
            is_admin = bool(u and u.role.name == "admin")
        except HTTPException:
            is_admin = False
    return dict(
        checked_at=iso(datetime.now(timezone.utc)),
        services=health.services(include_details=is_admin),
        ingestion=dict(
            configured=bool(s.firms_map_key),
            interval_minutes=s.ingest_interval_minutes,
            running=ingest.state["running"],
            last_run=iso(ingest.state["last_run"]),
            last_result=ingest.state["last_result"],
            last_error=ingest.state["last_error"] if is_admin else ("Last run failed" if ingest.state["last_error"] else None),
        ),
    )


@router.get("/system/logs", tags=["System"])
def logs(severity: str | None = Query(None, pattern="^(info|warning|error)$"), service: str | None = Query(None, max_length=40), limit: int = Query(100, ge=1, le=500), db: Session = Depends(get_db)):
    s = select(SystemLog)
    if severity: s = s.where(SystemLog.severity == severity)
    if service: s = s.where(SystemLog.service == service)
    rows = db.scalars(s.order_by(SystemLog.id.desc()).limit(limit)).all()
    return dict(services=db.scalars(select(SystemLog.service).distinct().order_by(SystemLog.service)).all(), items=[dict(id=x.id, timestamp=iso(x.timestamp), service=x.service, event=x.event, severity=x.severity, status=x.status) for x in rows])


@router.post("/system/sources/check", tags=["System"], status_code=202)
def check_now(tasks: BackgroundTasks, _: User = Depends(require("admin"))):
    tasks.add_task(health.check_sources)
    return dict(started=True)


@router.patch("/sources/{source_id}", tags=["Administration"])
def update_source(source_id: int, body: SourceUpdate, _: User = Depends(require("admin")), db: Session = Depends(get_db)):
    x = db.get(DataSource, source_id)
    if x is None:
        raise HTTPException(404, "Data source not found.")
    x.is_enabled = body.is_enabled
    db.commit()
    record("data sources", f"{x.name} {'enabled' if body.is_enabled else 'disabled'}")
    return dict(id=x.id, is_enabled=x.is_enabled)


@router.post("/ingestion/run", tags=["Administration"], status_code=202)
def run_ingestion(body: IngestRequest, tasks: BackgroundTasks, _: User = Depends(require("admin")), db: Session = Depends(get_db)):
    if not settings().firms_map_key:
        raise HTTPException(409, "FIRMS_MAP_KEY is not set on the server.")
    if not db.scalar(select(DataSource.is_enabled).where(DataSource.code == "firms_api")):
        raise HTTPException(409, "The FIRMS Area API source is disabled.")
    if ingest.state["running"]:
        raise HTTPException(409, "An ingestion run is already in progress.")

    def job():
        try:
            ingest.run(body.days)
        except Exception:
            pass     # already recorded by the service
    tasks.add_task(job)
    return dict(started=True)
