import type { Layer } from "@deck.gl/core";
import { ScatterplotLayer } from "@deck.gl/layers";
import { bbox, points } from "@turf/turf";
import { useCallback, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { axisX, axisY, Chart, legend, yearLabel, type Palette } from "@/components/charts/chart";
import { Callout, Load, PageHeader, Panel } from "@/components/common";
import { Legend, useLabels } from "@/components/map/fire-map";
import { MapView } from "@/components/map/map-view";
import { RegionSelect } from "@/components/region-select";
import { Button } from "@/components/ui/button";
import { Segmented, Slider } from "@/components/ui/controls";
import { TermTip } from "@/components/ui/overlay";
import { useCells, useOverview, useVegetation } from "@/hooks/queries";
import { month, number, percent, RISK } from "@/lib/format";
import { DEFAULT_THRESHOLDS, inRange, useUi, type Thresholds } from "@/store/ui";
import type { Cell } from "@/types";

const CLASSES = ["Bare or very sparse", "Sparse", "Moderate", "Dense"], TONES = ["#c4843f", "#ead6a0", "#7fcfae", "#1f7f5c"];
const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
const classify = (v: number, t: Thresholds) => (v < t.bare ? 0 : v < t.sparse ? 1 : v < t.moderate ? 2 : 3);
const mix = (a: number[], b: number[], t: number) => a.map((x, i) => Math.round(x + (b[i] - x) * t)) as [number, number, number];
const diverge = (v: number, span: number) => { const t = Math.max(-1, Math.min(1, v / span)), mid = [203, 213, 225]; return t < 0 ? mix(mid, [194, 94, 20], -t) : mix(mid, [15, 118, 122], t); };

export function ThresholdEditor() {
  const { thresholds: t, setThresholds } = useUi();
  return (
    <div>
      <Slider min={0} max={0.9} step={0.05} value={[t.bare, t.sparse, t.moderate]} onChange={([bare, sparse, moderate]) => setThresholds({ bare, sparse, moderate })} labels={["Upper limit of bare", "Upper limit of sparse", "Upper limit of moderate"]} />
      <ul className="num mt-2.5 grid gap-1.5 text-sm">
        {CLASSES.map((c, i) => {
          const lim = [null, t.bare, t.sparse, t.moderate, null];
          return (
            <li key={c} className="flex items-center gap-2">
              <span className="size-2.5 rounded-[3px] ring-1 ring-inset ring-black/15" style={{ background: TONES[i] }} />
              {c}
              <span className="code ml-auto text-subtle">{i === 0 ? `< ${number(lim[1], 2)}` : i === 3 ? `>= ${number(lim[3], 2)}` : `${number(lim[i], 2)}–${number(lim[i + 1], 2)}`}</span>
            </li>
          );
        })}
      </ul>
      <Button size="sm" variant="outline" className="mt-3" onClick={() => setThresholds(DEFAULT_THRESHOLDS)}>Restore defaults</Button>
    </div>
  );
}

export default function VegetationPage() {
  const [url, setUrl] = useSearchParams();
  const region = url.get("region") ? Number(url.get("region")) : null;
  const setRegion = (r: number | null) => setUrl(r != null ? { region: String(r) } : {}, { replace: true });

  const [view, setView] = useState<"class" | "anomaly" | "condition">("class"), [zoom, setZoom] = useState(1), { thresholds: t, range, baseMap } = useUi();
  const v = useVegetation(region), cells = useCells(region), labels = useLabels(true, zoom), items = useMemo(() => (cells.data?.items ?? []).filter((c) => c.ndvi != null), [cells.data]);
  const color = useCallback((c: Cell): [number, number, number] => (view === "class" ? rgb(TONES[classify(c.ndvi!, t)]) : view === "anomaly" ? (c.ndvi_anomaly == null ? [148, 163, 184] : diverge(c.ndvi_anomaly, 3)) : c.condition_index == null ? [148, 163, 184] : diverge(c.condition_index - 50, 50)), [view, t]);
  const layers = useMemo<Layer[]>(() => [new ScatterplotLayer<Cell>({ id: "veg", data: items, getPosition: (c) => [c.longitude, c.latitude], getFillColor: color, getRadius: 30000, radiusMinPixels: 5, radiusMaxPixels: 26, stroked: true, getLineColor: [11, 16, 32, 170], lineWidthMinPixels: 1, pickable: true, updateTriggers: { getFillColor: [view, t] } }), ...labels], [items, color, labels, view, t]);
  const box = useMemo(() => (region && items.length ? { box: bbox(points(items.map((x) => [x.longitude, x.latitude]))) as [number, number, number, number], key: `${region}` } : null), [region, items]);
  const rows = useMemo(() => inRange(v.data?.history ?? [], range), [v.data, range]);
  const counts = CLASSES.map((_, i) => items.filter((c) => classify(c.ndvi!, t) === i).length);

  const history = useCallback((p: Palette) => ({ tooltip: { valueFormatter: (x: number) => number(x, 3) }, xAxis: axisX(p, { data: rows.map((r) => r.period), axisLabel: yearLabel(rows.length) }), yAxis: axisY(p, { scale: true }), series: [{ type: "line", name: "Mean NDVI", data: rows.map((r) => r.ndvi), showSymbol: rows.length < 3, itemStyle: { color: p.veg }, lineStyle: { width: 2 } }] }), [rows]);
  const anomaly = useCallback((p: Palette) => ({ tooltip: { axisPointer: { type: "shadow" }, valueFormatter: (x: number) => `${number(x, 2)} standard deviations` }, xAxis: axisX(p, { data: rows.map((r) => r.period), axisLabel: yearLabel(rows.length), axisLine: { onZero: false } }), yAxis: axisY(p), series: [{ type: "bar", name: "NDVI anomaly", data: rows.map((r) => ({ value: r.anomaly, itemStyle: { color: (r.anomaly ?? 0) < 0 ? p.fire : p.veg } })), barWidth: "80%" }] }), [rows]);
  const compare = useCallback((p: Palette) => { const r = [...(v.data?.regions ?? [])].sort((a, b) => a.condition - b.condition).reverse(); return { grid: { right: 40 }, tooltip: { axisPointer: { type: "shadow" }, formatter: (s: { dataIndex: number }[]) => { const x = r[s[0].dataIndex]; return `<b>${x.name}</b><br>Condition index: ${number(x.condition, 1)}<br>NDVI: ${number(x.ndvi, 2)}<br>Anomaly: ${number(x.anomaly, 2)}<br>${x.cells} cells`; } }, xAxis: { ...axisY(p), max: 100, interval: 25 }, yAxis: axisX(p, { data: r.map((x) => x.name), axisLabel: { color: p.text, fontSize: 13, hideOverlap: false } }), series: [{ type: "bar", data: r.map((x) => x.condition), barWidth: "58%", itemStyle: { color: p.veg, borderRadius: [0, 4, 4, 0] }, label: { show: true, position: "right", color: p.subtle, formatter: (x: { value: number }) => number(x.value) } }] }; }, [v.data]);
  const relation = useCallback((p: Palette) => ({
    legend: legend(p, { itemHeight: 10, itemWidth: 10, icon: "circle" }), grid: { top: 40, left: 30, bottom: 22 }, tooltip: { trigger: "item", formatter: (x: { data: number[]; seriesName: string }) => `${(x.data as unknown as (number | string)[])[2]}<br>Dryness: ${number(x.data[0], 2)} kPa<br>NDVI anomaly: ${number(x.data[1], 2)}<br>Risk: ${x.seriesName}` },
    xAxis: { ...axisY(p), name: "Air dryness, vapour pressure deficit (kPa)", nameLocation: "middle", nameGap: 28, nameTextStyle: { color: p.subtle, fontSize: 12 } }, yAxis: { ...axisY(p), name: "NDVI anomaly", nameLocation: "middle", nameGap: 34, nameTextStyle: { color: p.subtle, fontSize: 12 } },
    series: RISK.map((n, i) => ({ type: "scatter", name: n, symbolSize: 6 + 3 * i, z: i + 2, itemStyle: { color: p.risk[i], opacity: i ? 0.95 : 0.4 }, data: items.filter((c) => c.risk_level === i && c.ndvi_anomaly != null && c.vpd_kpa != null).map((c) => [c.vpd_kpa, c.ndvi_anomaly, c.country]) })),
  }), [items]);

  const stats = useMemo(() => { const hi = items.filter((c) => (c.risk_level ?? 0) >= 1), lo = items.filter((c) => c.risk_level === 0), m = (a: Cell[], k: "vpd_kpa" | "rainfall_mm" | "ndvi_anomaly") => a.reduce((s, c) => s + (c[k] ?? 0), 0) / (a.length || 1); return { hi: hi.length, vpd: [m(hi, "vpd_kpa"), m(lo, "vpd_kpa")], rain: [m(hi, "rainfall_mm"), m(lo, "rainfall_mm")], ndvi: [m(hi, "ndvi_anomaly"), m(lo, "ndvi_anomaly")] }; }, [items]);
  const sensor = useOverview().data?.sensor ?? "satellite";

  return (
    <>
      <PageHeader
        title="Vegetation Analysis"
        description={<>Vegetation greenness from {sensor} <TermTip term="NDVI" explanation="Normalized Difference Vegetation Index (-1 to +1) measures live green canopy density from red and near-infrared reflectance." />, {month(v.data?.period)}. {v.data && !v.data.evi_available ? "EVI is not part of this dataset." : ""}</>}
      >
        <div className="w-full sm:w-56"><RegionSelect cellsOnly value={region} onChange={setRegion} /></div>
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px] short:grid-cols-[minmax(0,1fr)_270px] short:gap-3">
        <Panel flush className="overflow-hidden">
          <MapView label="Vegetation map" className="stage" layers={layers} base={baseMap === "satellite" || baseMap === "terrain" ? "auto" : baseMap} bounds={box} onZoom={setZoom} tooltip={(i) => (i.layer?.id === "veg" ? `${(i.object as Cell).country}\nNDVI ${number((i.object as Cell).ndvi, 2)}, anomaly ${number((i.object as Cell).ndvi_anomaly, 1)}\nCondition index ${number((i.object as Cell).condition_index)}` : null)}>
            <div className="absolute left-3 right-3 top-3 z-10"><Segmented label="Map value" value={view} onChange={setView} options={[{ value: "class", label: "NDVI class" }, { value: "anomaly", label: "Anomaly" }, { value: "condition", label: "Condition" }]} /></div>
            <Legend>{view === "class" ? <div className="flex flex-wrap gap-x-3">{CLASSES.map((c, i) => <span key={c} className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: TONES[i] }} />{c}</span>)}</div> : <div className="flex items-center gap-2"><span>{view === "anomaly" ? "Below normal" : "Lowest since 2015"}</span><span className="h-2 w-20 rounded-sm bg-[linear-gradient(90deg,#c25e14,#cbd5e1,#0f767a)]" /><span>{view === "anomaly" ? "Above normal" : "Highest"}</span></div>}</Legend>
          </MapView>
        </Panel>
        <div className="grid content-start gap-4">
          <Panel title="Class limits" note="Adjust NDVI thresholds for your biome. The map and distribution update live."><ThresholdEditor /></Panel>
          <Panel title="Class distribution" note={`${items.length} sample cells`}>
            <ul className="num grid gap-2.5 text-sm">
              {CLASSES.map((c, i) => (
                <li key={c}>
                  <div className="flex justify-between"><span>{c}</span><span className="font-medium">{counts[i]} <span className="font-normal text-subtle">({percent(items.length ? counts[i] / items.length : 0)})</span></span></div>
                  <div className="mt-1 h-2 rounded-[3px] bg-muted"><div className="h-full rounded-[3px] transition-[width] duration-200" style={{ width: `${items.length ? (100 * counts[i]) / items.length : 0}%`, background: TONES[i] }} /></div>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="NDVI over time" note={v.data?.region}><Load q={v} kind="chart">{() => <Chart option={history} label="Mean NDVI by month" />}</Load></Panel>
        <Panel title="Departure from normal" note={`Standard deviations from the 2015–2021 mean of the same month. ${sensor === "MODIS" ? "Terra's orbit has drifted since 2022, so part of the recent rise may come from sensor drift." : "Values after October 2026 come from NOAA-21, scaled to match Suomi NPP."}`}><Load q={v} kind="chart">{() => <Chart option={anomaly} label="NDVI anomaly by month" />}</Load></Panel>
        <Panel title="World regions compared" note="Condition index: 0 is the lowest and 100 the highest NDVI since 2015 for this month."><Load q={v} kind="chart" height={300}>{() => <Chart option={compare} height={300} label="Condition index by region" />}</Load></Panel>
        <Panel title="Vegetation, weather and fire risk" note="Each point is one sample cell"><Load q={cells} kind="chart" height={300}>{() => <Chart option={relation} height={300} label="NDVI anomaly against air dryness by risk level" />}</Load></Panel>
      </div>
      {cells.data && (
        <Callout tone="info" className="mt-4">
          {stats.hi ? (
            <>The {stats.hi} cells rated above Low have a mean air dryness of <b>{number(stats.vpd[0], 2)} kPa</b> (vs {number(stats.vpd[1], 2)} kPa in low-risk cells), received <b>{number(stats.rain[0])} mm</b> of rain (vs {number(stats.rain[1])} mm), and show a mean NDVI anomaly of <b>{number(stats.ndvi[0], 2)}</b> (vs {number(stats.ndvi[1], 2)}). </>
          ) : (
            <>No cell in this selection is currently rated above Low. </>
          )}
          These reflect spatial differences rather than single-factor causation. <Link to={region ? `/prediction?region=${region}` : "/prediction"} className="font-medium text-info-text underline underline-offset-4">See what drives each prediction</Link>.
        </Callout>
      )}
    </>
  );
}
