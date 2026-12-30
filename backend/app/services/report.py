"""Report files built from the database."""
import csv
import io
import json
from datetime import datetime, timezone

from reportlab.graphics.charts.barcharts import VerticalBarChart
from reportlab.graphics.charts.lineplots import LinePlot
from reportlab.graphics.shapes import Drawing
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import DataSource
from app.db.models import EnvironmentalData as Env
from app.db.models import FirePrediction as Pred
from app.db.models import Hotspot, Region
from app.db.models import VegetationData as Veg
from app.services import query
from app.services.predict import LEVELS, sensor
from app.services.wordmark import FLAME, WORDMARK, WORDMARK_WIDTH

MIDNIGHT, SKY, EMBER, SLATE, LINE = (colors.HexColor(x) for x in ("#0A1020", "#13797D", "#B9651A", "#55617A", "#DFDAD0"))


def collect(db: Session, region_id: int | None, start, end) -> dict:
    region, sub = query.cell_ids(db, region_id)
    f = query.HotspotFilter(date_from=start, date_to=end, country_id=None, world_id=None, satellite=None, confidence=None, risk=[], intensity=[], q=None, daynight=None)
    if region is not None:
        if region.kind == "country":
            f.country_id = region.id
        elif region.kind == "world":
            f.world_id = region.id
    def hs(*c):
        s = f.apply(select(*c).select_from(Hotspot))
        return s.where(Hotspot.cell_id == region.id) if region is not None and region.kind == "cell" else s
    n, frp, top, clusters = db.execute(hs(func.count(), func.sum(Hotspot.frp_mw), func.max(Hotspot.frp_mw), func.count(func.distinct(Hotspot.cluster_id)))).one()
    span = db.execute(hs(func.min(Hotspot.acq_date), func.max(Hotspot.acq_date))).one()
    countries = db.execute(hs(Region.name, func.count(), func.sum(Hotspot.frp_mw)).join(Region, Region.id == Hotspot.country_id).group_by(Region.name).order_by(func.count().desc()).limit(10)).all()
    lim = lambda s, col: s.where(col.in_(sub)) if sub is not None else s
    month = start.replace(day=1)
    monthly = db.execute(lim(select(Env.period, func.sum(Env.fire_pixels), func.sum(Env.burned_km2), func.avg(Env.temperature_max_c), func.avg(Env.relative_humidity),
                                    func.sum(Env.rainfall_mm) / func.count(), func.count(Env.fire_pixels), func.sum(Env.fire_density)).where(Env.period >= month, Env.period <= end), Env.region_id)
                         .group_by(Env.period).order_by(Env.period)).all()
    veg = db.execute(lim(select(Veg.period, func.avg(Veg.ndvi), func.avg(Veg.ndvi_anomaly), func.avg(Veg.condition_index)).where(Veg.period >= month, Veg.period <= end), Veg.region_id)
                     .group_by(Veg.period).order_by(Veg.period)).all()
    cells = query.cells_table(db, region_id)
    target = query.forecast_period(db)
    return dict(region=region, name=region.name if region else "Global", start=start, end=end, hotspots=dict(count=n, frp=frp, top=top, clusters=clusters, first=span[0], last=span[1]),
                countries=countries, monthly=monthly, vegetation=veg, cells=cells, target=target, hs=hs)


def build(db: Session, region_id, start, end, fmt: str) -> tuple[bytes, str]:
    d = collect(db, region_id, start, end)
    if fmt == "pdf":
        return _pdf(db, d), "application/pdf"
    rows = d["cells"]
    if fmt == "csv":
        b = io.StringIO()
        w = csv.DictWriter(b, fieldnames=list(rows[0]) if rows else ["id"])
        w.writeheader()
        w.writerows([{**r, "risk_level": None if r["risk_level"] is None else LEVELS[r["risk_level"]]} for r in rows])
        return ("\ufeff" + b.getvalue()).encode(), "text/csv"
    s = d["hs"](Hotspot, Region.name, Region.iso3).join(Region, Region.id == Hotspot.country_id, isouter=True)
    feats = [dict(type="Feature", geometry=dict(type="Point", coordinates=[r["longitude"], r["latitude"]]), properties=dict(layer="risk_cell", **{k: v for k, v in r.items() if k not in ("latitude", "longitude")})) for r in rows]
    for h, c, i in db.execute(s.order_by(Hotspot.frp_mw.desc()).limit(50000)):
        x = query.hotspot_dict(h, c, i)
        feats.append(dict(type="Feature", geometry=dict(type="Point", coordinates=[h.longitude, h.latitude]), properties=dict(layer="hotspot", **{k: v for k, v in x.items() if k not in ("latitude", "longitude")})))
    return json.dumps(dict(type="FeatureCollection", features=feats)).encode(), "application/geo+json"


def _num(v, d=0, unit=""):
    return "No data" if v is None else f"{v:,.{d}f}{unit}"


def _pdf(db: Session, d: dict) -> bytes:
    base = ParagraphStyle("b", fontName="Helvetica", fontSize=10.5, leading=15, textColor=colors.HexColor("#18243A"))
    h1 = ParagraphStyle("h1", parent=base, fontName="Helvetica-Bold", fontSize=22, leading=27, textColor=MIDNIGHT)
    h2 = ParagraphStyle("h2", parent=base, fontName="Helvetica-Bold", fontSize=13, leading=18, spaceBefore=14, spaceAfter=5, textColor=MIDNIGHT)
    small = ParagraphStyle("s", parent=base, fontSize=9, leading=12.5, textColor=SLATE)
    right = ParagraphStyle("r", parent=base, alignment=TA_RIGHT)
    W = 174 * mm

    def table(head, rows, widths, numeric=()):
        data = [[Paragraph(f"<b>{c}</b>", right if i in numeric else base) for i, c in enumerate(head)]] + [[Paragraph(str(c), right if i in numeric else base) for i, c in enumerate(r)] for r in rows]
        t = Table(data, colWidths=[w * W for w in widths], repeatRows=1)
        t.setStyle(TableStyle([("LINEBELOW", (0, 0), (-1, 0), 1, MIDNIGHT), ("LINEBELOW", (0, 1), (-1, -1), 0.4, LINE), ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                               ("LEFTPADDING", (0, 0), (-1, -1), 0), ("VALIGN", (0, 0), (-1, -1), "TOP")]))
        return t

    h, cells = d["hotspots"], d["cells"]
    lv = [sum(1 for c in cells if c["risk_level"] == i) for i in range(4)]
    out = [Paragraph("Wildfire report", h1), Paragraph(f"{d['name']}, {d['start']:%d %B %Y} to {d['end']:%d %B %Y}", ParagraphStyle("t", parent=base, fontSize=13, leading=19)),
           Paragraph(f"Created {datetime.now(timezone.utc):%d %B %Y, %H:%M} UTC from the FireGuard Intelligence database.", small)]
    out.append(Paragraph("Fire activity", h2))
    if h["count"]:
        out.append(Paragraph(f"VIIRS recorded <b>{h['count']:,}</b> detections between {h['first']:%d %B} and {h['last']:%d %B %Y}, with a combined radiative power of {_num(h['frp'])} MW. "
                             f"The strongest single detection reached {_num(h['top'])} MW. DBSCAN grouped the detections into {h['clusters']:,} clusters.", base))
        if d["region"] is None or d["region"].kind == "world":
            out += [Spacer(1, 6), table(["Country", "Detections", "Radiative power (MW)"], [[c, f"{n:,}", _num(f)] for c, n, f in d["countries"]], [.5, .22, .28], (1, 2))]
    else:
        out.append(Paragraph("The database holds no VIIRS detections for this region and period. The stored detections cover the most recent days only.", base))
    m = [x for x in d["monthly"] if x[6]]
    if m:
        out.append(Paragraph("Monthly fire history on sample cells", h2))
        dens = [float(x[7]) / x[6] for x in m]
        dr = Drawing(W, 150)
        if len(m) > 12:
            p = LinePlot()
            p.data = [list(enumerate(dens))]
            p.lines[0].strokeColor, p.lines[0].strokeWidth = EMBER, 1.6
            step = max(1, len(m) // 8)
            p.xValueAxis.valueSteps, p.xValueAxis.labelTextFormat = list(range(0, len(m), step)), lambda i: f"{m[int(i)][0]:%b %Y}"
            p.xValueAxis.labels.fontSize = p.yValueAxis.labels.fontSize = 8
        else:
            p = VerticalBarChart()
            p.data = [dens]
            p.bars[0].fillColor, p.bars[0].strokeColor = EMBER, None
            p.categoryAxis.categoryNames = [f"{x[0]:%b %Y}" for x in m]
            p.categoryAxis.labels.fontSize = p.valueAxis.labels.fontSize = 8
            p.valueAxis.valueMin = 0
            p.valueAxis.visibleGrid, p.valueAxis.gridStrokeColor = 1, LINE
        p.x, p.y, p.width, p.height = 34, 22, W - 50, 118
        dr.add(p)
        out += [dr, Paragraph(f"Mean {sensor()} fire pixels per 1,000 km² of vegetation per month. Months without complete satellite data are left out.", small)]
        burned = sum(x[2] for x in m if x[2] is not None)
        out.append(Paragraph(f"{'VNP64A1' if sensor() == 'VIIRS' else 'MCD64A1'} mapped {_num(burned)} km² of burned vegetation inside the {len(cells)} sample cells during these months.", base))
    out.append(Paragraph(f"Predicted risk for {d['target']:%B %Y}" if d["target"] else "Predicted risk", h2))
    if cells:
        out.append(table(["Risk level", "Sample cells", "Population in those cells"], [[LEVELS[i], lv[i], _num(sum(c["population"] or 0 for c in cells if c["risk_level"] == i))] for i in range(4)], [.4, .25, .35], (1, 2)))
        out += [Spacer(1, 8), table(["Highest predicted cells", "Position", "Probability", "Expected density", "Risk"],
                      [[c["country"], f"{c['latitude']:.2f}, {c['longitude']:.2f}", (">99%" if 0.995 <= c['probability'] < 1 else f"{100 * c['probability']:.0f}%"), _num(c["expected_density"], 1), LEVELS[c["risk_level"]]] for c in cells[:8] if c["risk_level"] is not None], [.32, .22, .15, .18, .13], (2, 3))]
        out.append(Paragraph("Probability is the model score for at least one detection in the month. It is not a certainty. Density is fire pixels per 1,000 km² of vegetation.", small))
    else:
        out.append(Paragraph("No sample cell lies inside this region, so no prediction is available.", base))
    if d["vegetation"]:
        a, b = d["vegetation"][0], d["vegetation"][-1]
        out.append(KeepTogether([Paragraph("Vegetation", h2), table(["Month", "Mean NDVI", "NDVI anomaly", "Condition index"], [[f"{x[0]:%B %Y}", _num(x[1], 2), _num(x[2], 2), _num(x[3])] for x in ([a, b] if a is not b else [a])], [.34, .22, .22, .22], (1, 2, 3)),
                                 Paragraph("The anomaly is in standard deviations from 2015 to 2021. The condition index places NDVI between the lowest and highest value of that month.", small)]))
    src = db.scalars(select(DataSource).order_by(DataSource.name)).all()
    out += [Paragraph("Sources and limits", h2), Paragraph("; ".join(s.name for s in src) + ".", small),
            Paragraph("Predictions and monthly history describe 600 sample cells of 0.5 degrees. They do not cover the area between the cells. Detections can include gas flares and volcanoes.", small)]
    buf = io.BytesIO()

    def outline(c, data):
        p, n = c.beginPath(), iter(data.split())
        for op in n:
            if op == "Z":
                p.close()
            else:
                v = [float(next(n)) for _ in range({"M": 2, "L": 2, "C": 6}[op])]
                {"M": p.moveTo, "L": p.lineTo, "C": p.curveTo}[op](*v)
        return p

    def logo(c, right, top, height):
        """Two flames and name, aligned to the right margin."""
        k = height / 116
        w = 0.78 * k
        name = WORDMARK_WIDTH * w
        c.saveState()
        c.translate(right - name - 36 * k, top - 0.5 * height)
        c.scale(k, -k)
        for color, data in FLAME:
            c.setFillColor(colors.HexColor(color))
            c.drawPath(outline(c, data), stroke=0, fill=1)
        c.restoreState()
        c.saveState()
        c.translate(right - name, top - 0.72 * height)
        c.scale(w, -w)
        c.setFillColor(MIDNIGHT)
        c.drawPath(outline(c, WORDMARK), stroke=0, fill=1)
        c.restoreState()

    def foot(c, doc):
        if doc.page == 1:
            logo(c, A4[0] - 18 * mm, A4[1] - 14 * mm, 44)
        c.setFont("Helvetica", 8.5)
        c.setFillColor(SLATE)
        c.drawString(18 * mm, 10 * mm, "FireGuard Intelligence")
        c.drawRightString(A4[0] - 18 * mm, 10 * mm, f"Page {doc.page}")
    SimpleDocTemplate(buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=18 * mm, bottomMargin=20 * mm, title=f"Wildfire report {d['name']}", author="FireGuard Intelligence").build(out, onFirstPage=foot, onLaterPages=foot)
    return buf.getvalue()
