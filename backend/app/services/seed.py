"""Loads the Colab export into the database. Runs once, when the regions table is empty."""
import json
import logging
import math
from datetime import date, datetime, timezone

import numpy as np
import pandas as pd
from sqlalchemy import func, insert, select, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.db.models import (AiModel, DataSource, EnvironmentalData, FirePrediction, Hotspot, ModelMetric, Region, Role, User, VegetationData)
from app.services import geo
from app.services.predict import lead, sensor

log = logging.getLogger("fireguard")
WORLD = {"Afrika": "Africa", "Amerika Selatan": "South America", "Amerika Utara": "North America", "Asia Tenggara": "Southeast Asia",
         "Asia lainnya": "Other Asia", "Eropa": "Europe", "Oseania": "Oceania", "Rusia": "Russia"}
CHECK = {"firms_ee": None, "firms_api": "https://firms.modaps.eosdis.nasa.gov/api/", "power": "https://power.larc.nasa.gov/api/system/manager/system/groupings",
         "mcd64": "https://e4ftl01.cr.usgs.gov/", "era5": "https://cds.climate.copernicus.eu/", "ndvi": "https://lpdaac.usgs.gov/",
         "vnp14": "https://e4ftl01.cr.usgs.gov/", "vj214": "https://lpdaac.usgs.gov/", "vnp13": None, "vj213": "https://lpdaac.usgs.gov/", "vnp64": "https://lpdaac.usgs.gov/", "vj164": None,
         "s2": "https://dataspace.copernicus.eu/", "pop": "https://www.worldpop.org/", "lc": "https://lpdaac.usgs.gov/"}
ENGLISH = {
    "firms_ee": ("NASA FIRMS daily raster, MODIS 1 km", "NASA LANCE", "Open NASA data. Cite LANCE/FIRMS and link its disclaimer.", "Monthly fire counts from 2015. Near real time quality."),
    "mcd64": ("MODIS MCD64A1 v6.1, burned area 500 m", "NASA LP DAAC", "Open data without restrictions.", "Published with a delay of a few months."),
    "era5": ("ERA5-Land monthly, about 11 km", "ECMWF Copernicus", "Copernicus C3S/CAMS licence. Attribution required.", "Reanalysis, not station measurements."),
    "ndvi": ("MODIS MOD13A3 v6.1, NDVI 1 km", "NASA LP DAAC", "Open data without restrictions.", "Terra stopped observing on 1 December 2026."),
    "vnp14": ("VIIRS Suomi NPP VNP14A1 v2, active fire 1 km", "NASA LP DAAC", "Open data without restrictions.", "Monthly fire counts from 2015 to October 2026. Suomi NPP stopped on 2 November 2026."),
    "vj214": ("VIIRS NOAA-21 VJ214A1 v2, active fire 1 km", "NASA LP DAAC", "Open data without restrictions.", "Continues Suomi NPP. Counts are scaled to match it."),
    "vnp13": ("VIIRS Suomi NPP VNP13A1 v2, NDVI 500 m", "NASA LP DAAC", "Open data without restrictions.", "NDVI until October 2026."),
    "vj213": ("VIIRS NOAA-21 VJ213A1 v2, NDVI 500 m", "NASA LP DAAC", "Open data without restrictions.", "Continues Suomi NPP. Values are scaled to match it."),
    "vnp64": ("VIIRS Suomi NPP VNP64A1 v2, burned area 500 m", "NASA LP DAAC", "Open data without restrictions.", "Published with a delay of a few months."),
    "vj164": ("VIIRS NOAA-20 VJ164A1 v2, burned area 500 m", "NASA LP DAAC", "Open data without restrictions.", "Used after VNP64A1 ends, once Earth Engine offers it."),
    "s2": ("Sentinel-2 L2A, 10 to 20 m", "ESA Copernicus", "Copernicus Sentinel data terms.", "Used for the CNN image patches."),
    "pop": ("WorldPop Global2 R2025A, 100 m", "University of Southampton", "CC BY 4.0", "Modelled estimates. Recent years are projections."),
    "lc": ("MODIS MCD12Q1 v6.1, land cover 2014", "NASA LP DAAC", "Open data without restrictions.", "Vegetation mask and forest share."),
    "firms_api": ("NASA FIRMS Area API, VIIRS 375 m", "NASA LANCE", "Open NASA data. Cite LANCE/FIRMS and link its disclaimer.", "Live detections. Needs a free MAP_KEY."),
    "power": ("NASA POWER Daily API, 0.5 degree", "NASA Langley", "Open NASA data. Attribute NASA POWER.", "Modelled weather, at most five parallel requests."),
}


def _read(name: str) -> pd.DataFrame:
    return pd.read_parquet(settings().artifacts_dir / "data" / name)


def _json(*p) -> dict:
    return json.loads(settings().artifacts_dir.joinpath(*p).read_text(encoding="utf-8"))


def _clean(v):
    if v is None or (isinstance(v, float) and not math.isfinite(v)):
        return None
    return v.item() if hasattr(v, "item") else v


def _rows(df: pd.DataFrame) -> list[dict]:
    df = df.astype(object).where(df.notna(), None)
    return df.to_dict("records")


def _pg_val(v):
    if v is None:
        return None
    if hasattr(v, "item"):
        v = v.item()
    if isinstance(v, dict):
        return json.dumps(v)
    if isinstance(v, float) and not math.isfinite(v):
        return None
    return v


def _bulk(db: Session, model, rows: list[dict], size: int = 5000) -> None:
    if not rows:
        return
    if db.bind.dialect.name == "postgresql":
        db.flush()
        cols = list(rows[0].keys())
        col_sql = ", ".join(cols)
        tbl = model.__tablename__
        raw = db.connection().connection.driver_connection
        with raw.cursor() as cur:
            with cur.copy(f"COPY public.{tbl} ({col_sql}) FROM STDIN") as copy:
                for r in rows:
                    copy.write_row(tuple(_pg_val(r[c]) for c in cols))
        log.info("Seeded %s rows into %s (COPY)", f"{len(rows):,}", tbl)
        return
    for i in range(0, len(rows), size):
        db.execute(insert(model), rows[i:i + size])


def seed_accounts(db: Session) -> None:
    if not db.scalar(select(func.count()).select_from(Role)):
        db.add_all([Role(id=1, name="viewer", description="Reads dashboards, maps and predictions"),
                    Role(id=2, name="analyst", description="Also runs clustering and predictions, and creates reports"),
                    Role(id=3, name="admin", description="Also manages users, data sources and ingestion")])
        db.commit()
    s = settings()
    if s.auth_mode == "local" and s.admin_password and not db.scalar(select(User).where(User.email == s.admin_email.lower())):
        db.add(User(email=s.admin_email.lower(), full_name="Administrator", password_hash=hash_password(s.admin_password), role_id=3))
        db.commit()


def seed(db: Session) -> bool:
    seed_accounts(db)
    if db.scalar(select(func.count()).select_from(Region)):
        return False
    log.info("First start: loading the Colab export into the database")
    manifest = _json("manifest.json")
    built = datetime.fromisoformat(manifest["dibuat"])

    # Data sources
    reg = pd.read_csv(settings().artifacts_dir / "data" / "registri_dataset.csv")
    for r in reg.itertuples():
        if r.kode == "vj164" and pd.isna(r.data_terakhir):      # optional collection that was not used
            continue
        name, provider, lic, note = ENGLISH[r.kode]
        last = pd.to_datetime(r.data_terakhir, errors="coerce")
        db.add(DataSource(code=r.kode, name=name, provider=provider, access_method=r.akses, license=lic, notes=note, check_url=CHECK[r.kode],
                          doi=r.doi if isinstance(r.doi, str) else None, last_data_at=None if pd.isna(last) or r.kode == "pop" else last.date()))
    db.flush()
    src = dict(db.execute(select(DataSource.code, DataSource.id)).all())

    # Regions: world regions, countries, sample cells
    for n in WORLD.values():
        db.add(Region(code=n.lower().replace(" ", "-"), kind="world", name=n))
    db.flush()
    world = dict(db.execute(select(Region.name, Region.id).where(Region.kind == "world")).all())
    seen = set()
    for f in geo.countries()["features"]:
        p = f["properties"]
        if p["iso3"] in seen:
            continue
        seen.add(p["iso3"])
        db.add(Region(code=p["iso3"], kind="country", name=p["name"], iso3=p["iso3"], parent_id=world.get(p["region"])))
    db.flush()
    country = dict(db.execute(select(Region.iso3, Region.id).where(Region.kind == "country")).all())
    names = dict(db.execute(select(Region.id, Region.name).where(Region.kind == "country")).all())
    cells = _read("sel_sampel.parquet")
    cells["iso3"] = cells.iso3.where(cells.iso3 != "-99", geo.country_codes(cells.lon.to_numpy(), cells.lat.to_numpy()))
    for c in cells.itertuples():
        cid = country[c.iso3]
        db.add(Region(code=c.sel_id, kind="cell", name=names[cid], iso3=c.iso3, parent_id=cid, latitude=c.lat, longitude=c.lon, area_km2=c.luas_km2,
                      vegetation_km2=c.luas_veg, forest_fraction=c.fraksi_hutan, elevation_m=c.elevasi, population=c.pop_kini))
    db.flush()
    cell = dict(db.execute(select(Region.code, Region.id).where(Region.kind == "cell")).all())

    # Monthly environment and vegetation
    schema = _json("model", "skema.json")
    p = _read("panel_fitur.parquet")
    p["region_id"], p["period"] = p.sel_id.map(cell), pd.to_datetime(p.bulan + "-01").dt.date
    an = _read("anomali.parquet")[["sel_id", "bulan", "skor_anomali"]]
    p = p.merge(an, on=["sel_id", "bulan"], how="left")
    last = p.bulan.max()
    feat = p[schema["fitur_tabular"]].astype(float)
    p["features"] = None
    latest = p.index[p.bulan == last]
    p["features"] = p["features"].astype(object)
    for i in latest:
        p.at[i, "features"] = {k: _clean(v) for k, v in feat.loc[i].items()}
    env = pd.DataFrame(dict(
        region_id=p.region_id, source_id=src["power"], period=p.period, temperature_c=p.suhu, temperature_max_c=p.p_suhumaks, relative_humidity=p.p_rh,
        wind_speed_ms=p.p_angin, rainfall_mm=p.p_hujan, vpd_kpa=p.p_vpd, soil_moisture=p.lengastanah, dry_days=p.p_harikering, fire_pixels=p.hotspot,
        fire_density=np.expm1(p.ld), burned_km2=p.luasbakar, anomaly_score=p.skor_anomali, is_anomaly=p.skor_anomali.notna(), features=p.features))
    rows = _rows(env)
    for r in rows:
        r["is_anomaly"] = bool(r["is_anomaly"])
    _bulk(db, EnvironmentalData, [r for r in rows if r["features"] is None])
    _bulk(db, EnvironmentalData, [r for r in rows if r["features"] is not None])
    g = p.groupby(["sel_id", "bln"]).ndvi
    lo, hi = g.transform("min"), g.transform("max")
    vci = (100 * (p.ndvi - lo) / (hi - lo)).where(hi - lo >= 0.02)
    _bulk(db, VegetationData, _rows(pd.DataFrame(dict(region_id=p.region_id, source_id=src.get("ndvi") or src["vj213"], period=p.period, ndvi=p.ndvi, ndvi_anomaly=p.anom_ndvi, condition_index=vci))))

    # Models, metrics, predictions
    u = _read("prediksi_uji.parquet")
    models = _models(db, u, schema, manifest, built)
    limits = schema["batas_level_log1p"]
    ev = pd.DataFrame(dict(region_id=u.sel_id.map(cell), model_id=models["xgboost"], origin="evaluation", horizon="1_month",
                           target_period=pd.to_datetime(u.bulan_target + "-01").dt.date, probability=u.p_rf, expected_density=np.expm1(u.ld_xgb.astype(float)),
                           lstm_density=np.expm1(u.ld_lstm.astype(float)), risk_level=np.digitize(u.ld_xgb, limits), actual_density=np.expm1(u.y_ld)))
    r = _read("risiko_terbaru.parquet")
    fc = pd.DataFrame(dict(region_id=r.sel_id.map(cell), model_id=models["xgboost"], origin="forecast", horizon="1_month",
                           target_period=pd.to_datetime(r.bulan_target + "-01").dt.date, probability=r.peluang, expected_density=r.kepadatan_prediksi.astype(float),
                           lstm_density=np.expm1(r.ld_lstm.astype(float)), risk_level=r.level, actual_density=None))
    _bulk(db, FirePrediction, [dict(x, created_at=built) for x in _rows(ev) + _rows(fc)])

    # Latest VIIRS detections
    t = _read("hotspot_terkini_klaster.parquet").drop_duplicates(["satelit", "lat", "lon", "tanggal", "jam_utc"])
    level = dict(zip(r.sel_id, r.level))
    code = [geo.cell_code(a, b) for a, b in zip(t.lon, t.lat)]
    iso = geo.country_codes(t.lon.to_numpy(), t.lat.to_numpy())
    d = pd.to_datetime(t.tanggal)
    h = pd.DataFrame(dict(
        source_id=src["firms_api"], country_id=[country.get(i) for i in iso], cell_id=[cell.get(c) for c in code], latitude=t.lat, longitude=t.lon,
        acquired_at=(d + pd.to_timedelta(t.jam_utc, unit="h")).dt.tz_localize("UTC"), acq_date=d.dt.date, acq_hour=t.jam_utc.astype(int), brightness_k=t.suhu_k,
        frp_mw=t.frp, confidence="nominal_high", satellite=t.satelit, is_day=t.siang, cluster_id=t.klaster.where(t.klaster >= 0), risk_level=[level.get(c) for c in code]))
    rows = _rows(h)
    for x in rows:
        x["acquired_at"] = x["acquired_at"].to_pydatetime()
        x["is_day"] = bool(x["is_day"])
        x["cluster_id"] = None if x["cluster_id"] is None else int(x["cluster_id"])
        x["risk_level"] = None if x["risk_level"] is None else int(x["risk_level"])
    _bulk(db, Hotspot, [dict(x, created_at=built) for x in rows])
    if db.bind.dialect.name == "postgresql":
        db.execute(text("analyze"))
    db.commit()
    log.info("Loaded %s cells, %s monthly rows, %s detections", len(cells), len(p), len(rows))
    return True


def _models(db: Session, u: pd.DataFrame, schema: dict, manifest: dict, built: datetime) -> dict[str, int]:
    e = _json("metrics", "evaluasi.json")["metrik"]
    y = u.y_ada.to_numpy() == 1

    def roc(p):
        i = np.argsort(-p.to_numpy(), kind="stable")
        q = p.to_numpy()[i]
        end = np.r_[np.flatnonzero(np.diff(q)), len(q) - 1]
        a, b = np.r_[0, np.cumsum(~y[i])[end] / (~y).sum()], np.r_[0, np.cumsum(y[i])[end] / y.sum()]
        s = np.unique(np.linspace(0, len(a) - 1, 120).astype(int))
        return [[round(float(m), 4), round(float(n), 4)] for m, n in zip(a[s], b[s])]

    hit = u.p_rf.to_numpy() >= e["random_forest"]["uji"]["ambang"]
    lim = schema["batas_level_log1p"]
    lv = pd.crosstab(np.digitize(u.y_ld, lim), np.digitize(u.ld_xgb, lim)).reindex(index=range(4), columns=range(4), fill_value=0).to_numpy().tolist()
    ex = lambda c: dict(metric=e["perbandingan_dengan_pembanding"][c]["ukuran"].replace("selisih ROC-AUC", "ROC-AUC gain").replace("penurunan RMSE", "RMSE reduction"),
                        value=e["perbandingan_dengan_pembanding"][c]["selisih"], interval=e["perbandingan_dengan_pembanding"][c]["selang95"],
                        better=e["perbandingan_dengan_pembanding"][c]["putusan"] == "lebih baik")
    period = f"{u.bulan_target.min()} to {u.bulan_target.max()}"
    varied = "" if sensor() == "VIIRS" else ", and scores changed between two training runs"
    when = "next month" if lead() == 1 else f"{lead()} months ahead"
    burned = "VNP64A1" if sensor() == "VIIRS" else "MCD64A1"
    tab = f"{u.sel_id.nunique()} sample cells, monthly, trained on 2016 to 2021, tested on {period}"
    ver = manifest["versi"] if "versi" in manifest else manifest["konfigurasi"]["versi"]
    rf, xg, ls, cn, dbs, iso = (e.get(k) for k in ("random_forest", "xgboost", "lstm", "cnn", "dbscan", "isolation_forest"))
    K = ("accuracy", "precision", "recall", "f1", "roc_auc", "brier")
    R = ("mae", "rmse", "r2")
    spec = [
        ("random_forest", "Random Forest", f"Classifies whether a cell will have at least one detection {when}", "online", tab, rf["uji"], rf["pembanding_klimatologi"], K,
         dict(confusion=[[int((~y & ~hit).sum()), int((~y & hit).sum())], [int((y & ~hit).sum()), int((y & hit).sum())]], labels=["No fire", "Fire"],
              roc=roc(u.p_rf), roc_baseline=roc(u.p_klim), threshold=rf["uji"]["ambang"], samples=rf["uji"]["n"], baseline="Mean of the same month in earlier years",
              comparison=ex("random_forest"), unseen_blocks_auc=rf.get("roc_auc_blok_baru"), interval=rf["selang95_roc_auc"]), ""),
        ("xgboost", "XGBoost", f"Predicts detection density {when}, then maps it to four risk levels", "online", tab,
         {**xg["uji"], "accuracy": xg["level"]["accuracy"], "f1": xg["level"]["f1_macro"]}, xg["pembanding_klimatologi"], R + ("accuracy", "f1"),
         dict(confusion=lv, labels=["Low", "Moderate", "High", "Very High"], level_limits=[float(np.expm1(x)) for x in lim], samples=xg["uji"]["n"],
              baseline="Mean of the same month in earlier years", comparison=ex("xgboost"), interval=xg["selang95_rmse"],
              note="Accuracy and F1 describe the four risk levels. F1 is the macro average."), ""),
        ("lstm", "LSTM", f"Reads 12 months of history and predicts fire {when}", "batch", tab, ls["uji_per_sel"], ls["pembanding_klimatologi_sel"], R,
         dict(samples=ls["uji_per_sel"]["n"], baseline="Mean of the same month in earlier years", comparison=ex("lstm"), regional_rmse=ls["uji_tren_wilayah"]["rmse"]),
         "Runs in the Colab notebook. This platform shows its stored results."),
        *([] if cn is None else [
        ("cnn", "CNN", "Separates burned from unburned Sentinel-2 patches", "batch",
         f"{sum(cn['patch'].values())} Sentinel-2 patches, 64 by 64 pixels at 20 m, labelled with {burned}", cn["uji"], cn["pembanding_logistik_nbr"], K,
         dict(samples=cn["uji"]["n"], split=cn["patch"], baseline="Logistic regression on NBR, NDVI and SWIR", comparison=ex("cnn")),
         f"Preliminary. Only {cn['uji']['n']} test patches{varied}. Labels come from a satellite product, not field checks.")]),
        ("dbscan", "DBSCAN", "Groups nearby detections into clusters", "online", "Latest VIIRS detections", dict(silhouette=dbs["silhouette"], noise_share=dbs["noise"]), None,
         ("silhouette", "noise_share"), dict(eps_km=dbs["eps_km"], min_samples=dbs["min_samples"], clusters=dbs["klaster"]),
         "Unsupervised. Accuracy, precision, recall and F1 do not apply."),
        ("isolation_forest", "Isolation Forest", "Flags months with unusual fire and weather combinations", "batch", f"{u.sel_id.nunique()} sample cells, trained on 2015 to 2021",
         dict(burned_percent_anomaly=iso["rerata_persen_terbakar_anomali"], burned_percent_normal=iso["rerata_persen_terbakar_normal"]), None,
         ("burned_percent_anomaly", "burned_percent_normal"), dict(anomalies=iso["jumlah_anomali_setelah_latih"], share=iso["porsi"]),
         "Unsupervised. Accuracy, precision, recall and F1 do not apply. Burned area serves as an external check."),
    ]
    ids = {}
    for code, name, task, status, data, m, b, keys, ev, note in spec:
        row = AiModel(code=code, name=name, task=task, version=ver, status=status, dataset=data, trained_at=built, evaluation=ev, notes=note)
        db.add(row)
        db.flush()
        ids[code] = row.id
        for who, vals in (("model", m), ("baseline", b)):
            db.add_all([ModelMetric(model_id=row.id, subject=who, metric=k, value=float(vals[k])) for k in keys if vals and vals.get(k) is not None])
    db.flush()
    return ids
