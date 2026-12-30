"""Country lookup and sample cell lookup for detections."""
import json
import math
from functools import lru_cache

import numpy as np
from shapely.geometry import shape
from shapely.strtree import STRtree
import shapely

from app.core.config import settings

CELL = 0.5


@lru_cache
def countries() -> dict:
    return json.loads((settings().artifacts_dir / "countries.geojson").read_text(encoding="utf-8"))


@lru_cache
def _tree():
    f = countries()["features"]
    geo = [shape(x["geometry"]).buffer(0) for x in f]
    return STRtree(geo), np.array([x["properties"]["iso3"] for x in f])


def country_codes(lon: np.ndarray, lat: np.ndarray) -> np.ndarray:
    """ISO3 per point. Points just off the simplified coastline take the nearest country within 0.3 degrees."""
    tree, iso = _tree()
    pts = shapely.points(lon, lat)
    out = np.full(len(pts), None, dtype=object)
    p, g = tree.query(pts, predicate="within")
    out[p] = iso[g]
    left = np.flatnonzero(out == None)  # noqa: E711
    if len(left):
        p, g = tree.query_nearest(pts[left], max_distance=0.3, all_matches=False)
        out[left[p]] = iso[g]
    return out


def cell_code(lon: float, lat: float) -> str:
    c = lambda v: (math.floor(v / CELL) + 0.5) * CELL
    return f"{c(lon):+07.2f}{c(lat):+06.2f}"
