"""Inference with the exported Random Forest and XGBoost models."""
import json
import threading
from functools import lru_cache

import numpy as np
import pandas as pd

from app.core.config import settings

LEVELS = ["Low", "Moderate", "High", "Very High"]
GROUPS = {
    "Temperature": ("suhu", "p_suhumaks", "anom_suhu"), "Humidity": ("titikembun", "p_rh", "p_vpd", "anom_p_vpd"), "Wind speed": ("p_angin", "anom_p_angin"),
    "Rainfall and dryness": ("hujan", "hujan3", "hujan12", "p_harikering", "p_deretkering", "anom_p_hujan", "lengastanah", "anom_lengastanah"),
    "Vegetation condition": ("ndvi", "d_ndvi", "anom_ndvi"),
    "Hotspot density": ("ld", "ld_lag1", "ld_lag2"), "Historical fire activity": ("ld_target_tahun_lalu", "ld_rata12", "klim_ld_target", "klim_p_target", "bakar12_lag3"),
    "Land cover": ("fraksi_veg", "fraksi_hutan"), "Terrain, population and season": ("elevasi", "lereng", "log_pop", "abs_lat", "sin_target", "cos_target"),
}
GROUP_OF = {f: g for g, fs in GROUPS.items() for f in fs}
_lock = threading.Lock()


class ModelUnavailable(RuntimeError):
    pass


@lru_cache
def schema() -> dict:
    return json.loads((settings().artifacts_dir / "model" / "skema.json").read_text(encoding="utf-8"))


def lead() -> int:
    """Months between the last input month and the predicted month. Exports of the MODIS notebook always used one."""
    return int(schema().get("jarak_bulan", 1))


def sensor() -> str:
    return schema().get("sensor", "MODIS")


def add_months(d, n: int):
    m = d.year * 12 + d.month - 1 + n
    return d.replace(year=m // 12, month=m % 12 + 1)


@lru_cache
def _load():
    try:
        import joblib
        import xgboost as xgb
    except ImportError as e:
        raise ModelUnavailable(f"Package {e.name} is not installed. Install requirements-ml.txt.") from e
    base = settings().artifacts_dir / "model"
    try:
        rf = joblib.load(base / "rf_risiko.joblib")
        booster = xgb.Booster()
        booster.load_model(base / "xgb_tingkat_risiko.json")
    except Exception as e:
        raise ModelUnavailable(f"Model files could not be loaded: {e}") from e
    rf.steps[-1][1].n_jobs = 1
    return rf, booster, xgb


def predict(features: dict) -> dict:
    cols = schema()["fitur_tabular"]
    missing = [c for c in cols if features.get(c) is None]
    if len(missing) > 0.25 * len(cols):
        raise ValueError(f"Too many missing inputs: {', '.join(missing[:6])}")
    with _lock:
        rf, booster, xgb = _load()
        x = pd.DataFrame([{c: features.get(c) for c in cols}], dtype=float)
        p = float(rf.predict_proba(x)[0, 1])
        m = xgb.DMatrix(x)
        ld = max(0.0, float(booster.predict(m)[0]))
        contrib = booster.predict(m, pred_contribs=True)[0]
    factors: dict[str, float] = {}
    for c, v in zip(cols, contrib[:-1]):
        factors[GROUP_OF[c]] = factors.get(GROUP_OF[c], 0.0) + float(v)
    level = int(np.digitize(ld, schema()["batas_level_log1p"]))
    return dict(probability=p, expected_density=float(np.expm1(ld)), risk_level=level, risk=LEVELS[level], confidence=max(p, 1 - p),
                factors=sorted([dict(name=k, effect=round(v, 4)) for k, v in factors.items()], key=lambda f: -abs(f["effect"])), missing=missing)


def self_test() -> dict:
    """Runs one real inference so that the health page reports an actual result."""
    cols = schema()["fitur_tabular"]
    r = predict({c: 0.0 for c in cols})
    return dict(ok=0 <= r["probability"] <= 1)


def cluster(lat: np.ndarray, lon: np.ndarray, eps_km: float, min_samples: int) -> np.ndarray:
    try:
        from sklearn.cluster import DBSCAN
    except ImportError as e:
        raise ModelUnavailable("Package scikit-learn is not installed. Install requirements-ml.txt.") from e
    if len(lat) < min_samples:
        return np.full(len(lat), -1)
    return DBSCAN(eps=eps_km / 6371.0088, min_samples=min_samples, metric="haversine", algorithm="ball_tree").fit_predict(np.radians(np.c_[lat, lon]))
