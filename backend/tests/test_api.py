import csv
import io
import json
from datetime import date

import pandas as pd
import pytest

from app.core.config import settings

V = "/api/v1"
data = lambda n: pd.read_parquet(settings().artifacts_dir / "data" / n)


def test_overview_matches_export(client):
    k = {x["code"]: x for x in client.get(f"{V}/overview").json()["kpis"]}
    t, r = data("hotspot_terkini_klaster.parquet"), data("risiko_terbaru.parquet")
    assert k["hotspots"]["value"] == (t.tanggal == t.tanggal.max()).sum() == sum(k["hotspots"]["trend"])
    assert k["high_risk"]["value"] == (r.level >= 2).sum()
    assert k["risk_index"]["value"] == pytest.approx(100 * r.peluang.mean(), abs=0.06)
    p = data("panel_fitur.parquet")
    b = p[p.luasbakar.notna()].groupby("bulan").luasbakar.sum()
    assert k["burned"]["value"] == pytest.approx(b.iloc[-1], abs=1)
    assert k["sources"]["value"] is None or k["sources"]["period"]


def test_hotspot_filters_sorting_and_pages(client):
    a = client.get(f"{V}/hotspots?page_size=50&sort=frp_mw&order=desc").json()
    f = [x["frp_mw"] for x in a["items"]]
    assert a["total"] == 120282 and f == sorted(f, reverse=True) and len(f) == 50
    b = client.get(f"{V}/hotspots?page_size=50&page=2&sort=frp_mw").json()
    assert not {x["id"] for x in a["items"]} & {x["id"] for x in b["items"]}
    c = client.get(f"{V}/hotspots?q=indonesia&satellite=N20").json()
    assert c["total"] > 0 and all(x["country"] == "Indonesia" and x["satellite"] == "NOAA-20" for x in c["items"])
    x = a["items"][0]
    assert client.get(f"{V}/hotspots", params=dict(q=x["code"])).json()["items"][0]["id"] == x["id"] == client.get(f"{V}/hotspots/{x['id']}").json()["id"]
    d = client.get(f"{V}/hotspots", params=dict(q=f"{x['latitude']}, {x['longitude']}")).json()
    assert any(y["id"] == x["id"] for y in client.get(f"{V}/hotspots", params=dict(q=f"{x['latitude']}, {x['longitude']}", page_size=200)).json()["items"]) and d["total"] >= 1
    assert client.get(f"{V}/hotspots?intensity=extreme").json()["total"] == (data("hotspot_terkini_klaster.parquet").frp >= 200).sum()
    assert client.get(f"{V}/hotspots?q=%25").json()["total"] >= 0
    assert client.get(f"{V}/hotspots?intensity=wrong").status_code == 422
    assert client.get(f"{V}/hotspots/999999999").status_code == 404


def test_points_and_stats_agree(client):
    q = "world_id=" + str(next(w["id"] for w in client.get(f"{V}/regions").json()["world"] if w["name"] == "Southeast Asia"))
    n = client.get(f"{V}/hotspots?{q}").json()["total"]
    p, s = client.get(f"{V}/hotspots/points?{q}").json(), client.get(f"{V}/hotspots/stats?{q}").json()
    assert n == p["total"] == len(p["rows"]) == s["total"] == sum(sum(h) for h in s["hourly"].values())
    assert sum(s["risk"]) + s["risk_not_assessed"] == n
    assert len(client.get(f"{V}/hotspots/points?limit=500").json()["rows"]) == 500


def test_exports(client):
    q = "q=indonesia&daynight=night"
    n = client.get(f"{V}/hotspots?{q}").json()["total"]
    rows = list(csv.DictReader(io.StringIO(client.get(f"{V}/hotspots/export?{q}&format=csv").text)))
    g = client.get(f"{V}/hotspots/export?{q}&format=geojson").json()
    assert len(rows) == len(g["features"]) == n


def test_clusters(client, admin):
    c = client.get(f"{V}/clusters").json()
    assert c["total"] == 2210 and c["clustered"] + round(0.5044395670175088 * 120282) == 120282
    assert client.post(f"{V}/clusters/run", json={}).status_code == 401
    r = client.post(f"{V}/clusters/run", json=dict(eps_km=5, min_samples=10), headers=admin).json()
    assert len(r["days"]) == 2 and all(d["clusters"] > 0 for d in r["days"])
    assert client.post(f"{V}/clusters/run", json=dict(eps_km=900), headers=admin).status_code == 422


def test_prediction_equals_notebook(client, admin):
    cells = client.get(f"{V}/cells").json()["items"]
    r = data("risiko_terbaru.parquet").set_index("sel_id")
    assert len(cells) == 600
    from datetime import date
    from app.services import predict
    target = str(predict.add_months(date.fromisoformat(client.get(f"{V}/cells").json()["climate_period"]), predict.lead()))[:10]
    for c in cells[:12] + cells[-6:]:
        p = client.post(f"{V}/predictions", json=dict(region_id=c["id"]), headers=admin).json()
        assert p["probability"] == pytest.approx(r.peluang[c["code"]], abs=1e-9)
        assert p["expected_density"] == pytest.approx(float(r.kepadatan_prediksi[c["code"]]), rel=1e-5)
        assert p["risk_level"] == r.level[c["code"]] and p["target_period"] == target
    h = client.post(f"{V}/predictions", json=dict(region_id=cells[0]["id"], horizon="7d"), headers=admin)
    assert h.status_code == 422
    log = client.get(f"{V}/predictions/history").json()
    assert log[0]["status"] == "rejected" and log[1]["status"] == "completed"
    assert client.get(f"{V}/overview").json()["forecast_period"] == target


def test_models_match_notebook(client):
    m = {x["code"]: x for x in client.get(f"{V}/models").json()["models"]}
    rf = m["random_forest"]
    c = rf["evaluation"]["confusion"]
    assert (c[0][0] + c[1][1]) / (sum(c[0]) + sum(c[1])) == pytest.approx(rf["metrics"]["accuracy"])
    assert c[1][1] / (c[1][0] + c[1][1]) == pytest.approx(rf["metrics"]["recall"])
    assert "accuracy" not in m["dbscan"]["metrics"] and "accuracy" not in m["isolation_forest"]["metrics"]


def test_other_reads(client):
    cid = client.get(f"{V}/cells").json()["items"][0]["id"]
    d = client.get(f"{V}/cells/{cid}").json()
    assert len(d["history"]) == 143 and d["predictions"][-1]["origin"] == "forecast"
    f = client.get(f"{V}/forecast").json()
    assert f["rows"][-1]["observed"] is None and sum(f["rows"][-1]["levels"]) == 600
    for u in ("history", "vegetation", "anomalies", "sources", "regions/boundaries", "system/services", "system/logs"):
        assert client.get(f"{V}/{u}").status_code == 200, u
    assert client.get(f"{V}/history?region_id=99999").status_code == 404


def test_services_do_not_claim_missing_systems(client):
    s = {x["code"]: x["status"] for x in client.get(f"{V}/system/services").json()["services"]}
    assert s["database"] == "online" and s["inference"] == "online"
    assert s["supabase"] == s["ec2"] == s["ingestion"] == "not_configured"


@pytest.mark.parametrize("fmt,magic", [("pdf", b"%PDF"), ("csv", b"\xef\xbb\xbf"), ("geojson", b'{"type"')])
def test_reports(client, admin, fmt, magic):
    c = next(x for x in client.get(f"{V}/regions").json()["countries"] if x["name"] == "Indonesia")
    b = dict(region_id=c["id"], period_start="2026-01-01", period_end="2026-12-29", format=fmt)
    assert client.post(f"{V}/reports", json=b).status_code == 401
    r = client.post(f"{V}/reports", json=b, headers=admin)
    assert r.status_code == 201, r.text
    f = client.get(f"{V}/reports/{r.json()['id']}/file", headers=admin)
    assert f.content.startswith(magic) and len(f.content) == r.json()["size_bytes"]
    assert client.post(f"{V}/reports", json={**b, "period_end": "2025-01-01"}, headers=admin).status_code == 422


def test_roles(client, admin):
    u = client.post(f"{V}/users", json=dict(email="v@example.org", password="another-long-one", role="viewer"), headers=admin)
    assert u.status_code == 201
    v = {"Authorization": "Bearer " + client.post(f"{V}/auth/login", json=dict(email="v@example.org", password="another-long-one")).json()["token"]}
    assert client.get(f"{V}/users", headers=v).status_code == 403 and client.get(f"{V}/reports", headers=v).status_code == 403
    client.patch(f"{V}/users/{u.json()['id']}", json=dict(role="analyst"), headers=admin)
    assert client.get(f"{V}/reports", headers=v).status_code == 200
    client.patch(f"{V}/users/{u.json()['id']}", json=dict(is_active=False), headers=admin)
    assert client.get(f"{V}/auth/me", headers=v).status_code == 401
    assert client.get(f"{V}/auth/me", headers={"Authorization": "Bearer x.y.z"}).status_code == 401
    assert client.post(f"{V}/ingestion/run", json={}, headers=admin).status_code == 409


def test_ingestion_parses_and_skips_duplicates(client, monkeypatch):
    from app.db.session import SessionLocal
    from app.services import ingest
    head = "latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_ti5,frp,daynight\n"
    body = "-2.5,113.9,340.1,0.4,0.4,2026-12-29,612,N20,VIIRS,n,2.0NRT,290,12.5,D\n-2.5,113.9,340.1,0.4,0.4,2026-12-29,612,N20,VIIRS,n,2.0NRT,290,12.5,D\n-2.6,113.8,320.1,0.4,0.4,2026-12-29,614,N20,VIIRS,l,2.0NRT,290,2.5,D\n"
    d = ingest.parse(head + body)
    assert len(d) == 1 and d.acquired_at.iloc[0].isoformat() == "2026-12-29T06:12:00+00:00"
    with pytest.raises(ValueError):
        ingest.parse("Invalid MAP_KEY.")
    with SessionLocal() as db:
        assert ingest.store(db, d) == 1 and ingest.store(db, d) == 0
        db.rollback()


def test_websocket(client):
    with client.websocket_connect("/ws") as ws:
        assert json.loads(ws.receive_text())["type"] == "clients"


def test_dates_are_validated(client):
    assert client.get(f"{V}/hotspots?date_from=not-a-date").status_code == 422
    assert client.get(f"{V}/hotspots?date_from={date(2030, 1, 1)}").json()["total"] == 0


def test_accounts_and_downloads_can_be_turned_off(client, admin, monkeypatch):
    from app.core.config import Settings, settings
    assert not Settings.model_fields["accounts_enabled"].default and not Settings.model_fields["downloads_enabled"].default
    monkeypatch.setattr(settings(), "accounts_enabled", False)
    monkeypatch.setattr(settings(), "downloads_enabled", False)
    c = client.get(f"{V}/auth/config").json()
    assert c["accounts"] is False and c["downloads"] is False
    assert client.post(f"{V}/auth/login", json=dict(email="admin@example.org", password="a-long-password")).status_code == 404
    for method, path in (("get", "users"), ("get", "reports"), ("get", "hotspots/export"), ("post", "system/sources/check")):
        assert getattr(client, method)(f"{V}/{path}", headers=admin).status_code == 404, path
    assert client.get(f"{V}/overview", headers=admin).status_code == 200
