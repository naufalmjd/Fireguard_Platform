import type { Layer } from "@deck.gl/core";
import { ScatterplotLayer } from "@deck.gl/layers";
import { useMutation } from "@tanstack/react-query";
import { bbox, points } from "@turf/turf";
import { CalendarX2, LoaderCircle, Play } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";
import { axisX, axisY, Chart, legend, yearLabel, type Palette } from "@/components/charts/chart";
import { Callout, Empty, Facts, Load, PageHeader, Panel, Risk, RiskScale, Skeleton, Table, Td, Th } from "@/components/common";
import { Legend, riskColor, riskSize, useLabels } from "@/components/map/fire-map";
import { MapView } from "@/components/map/map-view";
import { RegionSelect } from "@/components/region-select";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { useCell, useCells, useForecast, useModels } from "@/hooks/queries";
import { send } from "@/lib/api";
import { compact, month, monthShort, number, percent, position, RISK } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useAuth, useCan } from "@/store/auth";
import { inRange, useUi } from "@/store/ui";
import type { Cell, Factor, PredictionResult } from "@/types";

export default function Prediction() {
  const [url, setUrl] = useSearchParams(), [horizon, setHorizon] = useState("1_month"), [zoom, setZoom] = useState(1), [target, setTarget] = useState<{ latitude: number; longitude: number; zoom: number; key: number } | null>(null);
  const { t } = useT();
  const region = url.get("region") ? Number(url.get("region")) : null;
  const id = url.get("cell") ? Number(url.get("cell")) : null;

  const setRegion = (r: number | null) => {
    const next: Record<string, string> = {};
    if (r != null) next.region = String(r);
    setUrl(next, { replace: true });
  };
  const choose = (c: Cell | null) => {
    const next: Record<string, string> = {};
    if (region != null) next.region = String(region);
    if (c) next.cell = String(c.id);
    setUrl(next, { replace: true });
    if (c) setTarget({ latitude: c.latitude, longitude: c.longitude, zoom: Math.max(4, zoom), key: Date.now() });
  };

  const cells = useCells(region), forecast = useForecast(region), models = useModels(), { range, baseMap, dark: theme } = useUi(), dark = baseMap === "auto" ? theme : baseMap !== "light", labels = useLabels(true, zoom, true);
  const ok = forecast.data?.horizons.find((h) => h.code === horizon)?.available ?? true;
  useEffect(() => { const c = cells.data?.items.find((x) => x.id === id); if (c && !target) setTarget({ latitude: c.latitude, longitude: c.longitude, zoom: 4, key: 1 }); }, [cells.data]); // eslint-disable-line

  const layers = useMemo<Layer[]>(() => [
    new ScatterplotLayer<Cell>({ id: "cells", data: [...(cells.data?.items ?? [])].reverse(), getPosition: (c) => [c.longitude, c.latitude], getFillColor: (c) => riskColor(c.risk_level, dark), getRadius: (c) => 1.2 * riskSize(c, zoom), radiusUnits: "pixels", stroked: true, getLineColor: (c) => (c.id === id || (c.risk_level === 3 && dark) ? [255, 255, 255, 255] : [11, 16, 32, 190]), getLineWidth: (c) => (c.id === id ? 4 : c.risk_level === 3 ? 1.6 : 1), lineWidthUnits: "pixels", pickable: true, updateTriggers: { getFillColor: dark, getLineColor: [id, dark], getLineWidth: id, getRadius: Math.floor(zoom) } }), ...labels], [cells.data, id, labels, Math.floor(zoom), dark]);
  const box = useMemo(() => { const c = cells.data?.items; return region && c?.length ? { box: bbox(points(c.map((x) => [x.longitude, x.latitude]))) as [number, number, number, number], key: `${region}` } : null; }, [region, cells.data]);
  const rows = useMemo(() => { const r = inRange(forecast.data?.rows ?? [], range); return r.length ? r : (forecast.data?.rows ?? []); }, [forecast.data, range]);

  const timeline = useCallback((p: Palette) => ({
    legend: legend(p), grid: { top: 36 }, tooltip: { valueFormatter: (v: number | null) => (v == null ? "Not yet observed" : number(v, 1)) }, xAxis: axisX(p, { data: rows.map((r) => r.period), axisLabel: yearLabel(rows.length) }), yAxis: axisY(p),
    series: [{ type: "line", name: "Observed", data: rows.map((r) => r.observed), itemStyle: { color: p.fire }, lineStyle: { width: 2 }, showSymbol: false }, { type: "line", name: "XGBoost", data: rows.map((r, i) => (i === rows.length - 1 ? { value: r.xgboost, symbolSize: 9 } : r.xgboost)), itemStyle: { color: p.info }, lineStyle: { width: 2 }, symbol: "circle", symbolSize: 0, showAllSymbol: true }, { type: "line", name: "LSTM", data: rows.map((r) => r.lstm), itemStyle: { color: p.subtle }, lineStyle: { width: 2, type: "dashed" }, showSymbol: false }],
  }), [rows]);

  const mix = useCallback((p: Palette) => ({
    legend: legend(p, { itemHeight: 10, itemWidth: 10 }), grid: { top: 36 }, tooltip: { axisPointer: { type: "shadow" }, valueFormatter: (v: number) => `${v} cells` }, xAxis: axisX(p, { data: rows.map((r) => r.period), axisLabel: yearLabel(rows.length) }), yAxis: axisY(p),
    series: [1, 2, 3].map((i) => ({ type: "bar", stack: "a", name: RISK[i], data: rows.map((r) => r.levels[i]), itemStyle: { color: p.risk[i], borderColor: p.surface, borderWidth: 1 }, barWidth: "78%" })),
  }), [rows]);

  const factors = useCallback((p: Palette) => {
    const g = [...(models.data?.importance.groups ?? [])].reverse();
    return { grid: { right: 48 }, tooltip: { axisPointer: { type: "shadow" }, valueFormatter: (v: number) => number(v, 4) }, xAxis: { ...axisY(p), splitNumber: 3 }, yAxis: axisX(p, { data: g.map((x) => x.name), axisLabel: { color: p.text, fontSize: 13, hideOverlap: false } }), series: [{ type: "bar", data: g.map((x) => x.value), barWidth: "60%", itemStyle: { color: p.primary, borderRadius: [0, 4, 4, 0] }, label: { show: true, position: "right", color: p.subtle, fontSize: 12, formatter: (x: { value: number }) => number(x.value, 3) } }] };
  }, [models.data]);

  const risky = cells.data?.items.filter((c) => (c.risk_level ?? 0) >= 1) ?? [];

  return (
    <>
      <PageHeader title={t("Fire Risk Prediction")} description={<>Random Forest & XGBoost — {month(cells.data?.forecast_period)} ({month(cells.data?.climate_period)}).</>}>
        <div className="w-full sm:w-56"><RegionSelect cellsOnly value={region} onChange={setRegion} /></div>
        <Segmented label="Forecast horizon" value={horizon} onChange={setHorizon} options={(forecast.data?.horizons ?? [{ code: "1_month", label: "Next month", available: true }]).toSorted((a, b) => +b.available - +a.available).map((h) => ({ value: h.code, label: h.label, off: !h.available }))} />
      </PageHeader>
      {!ok ? (
        <Panel>
          <Empty title={`No ${forecast.data?.horizons.find((h) => h.code === horizon)?.label.toLowerCase()} forecast yet`} icon={<CalendarX2 />} className="py-20">
            {forecast.data?.horizon_note}
            <div className="mt-4"><Button size="sm" onClick={() => setHorizon("1_month")}>Show the monthly forecast</Button></div>
          </Empty>
        </Panel>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px] short:grid-cols-[minmax(0,1fr)_320px] short:gap-3">
            <Panel flush className="overflow-hidden">
              <MapView label="Predicted fire risk per sample cell" className="stage" layers={layers} base={baseMap} bounds={box} target={target} onZoom={setZoom} onPick={(i) => { if (i.layer?.id !== "cells") return false; choose(i.object as Cell); return true; }} tooltip={(i) => (i.layer?.id === "cells" ? `${(i.object as Cell).country}\n${RISK[(i.object as Cell).risk_level ?? 0]} risk, score ${percent((i.object as Cell).probability)}` : null)}>
                <Legend><RiskScale className="gap-x-3" /></Legend>
              </MapView>
            </Panel>
            {id ? (
              <CellPanel id={id} onClose={() => choose(null)} />
            ) : (
              <Panel title={t("Cells above low risk")} note={cells.data ? `${risky.length} / ${cells.data.items.length}` : undefined} flush className="beside overflow-hidden">
                <Load q={cells} kind="table" height={500} empty={() => !risky.length && <Empty title={t("Every cell here is rated Low")}>Choose another region or select a cell directly on the map.</Empty>}>
                  {() => (
                    <Table className="mt-2 max-h-[420px] overflow-y-auto lg:max-h-[calc(100%-12px)] short:[&_td]:px-2.5 short:[&_th]:px-2.5" head={<><Th>{t("Region")}</Th><Th>{t("Risk")}</Th><Th className="text-right">{t("Model score")}</Th></>}>
                      {risky.map((c) => (
                        <tr key={c.id} tabIndex={0} onClick={() => choose(c)} onKeyDown={(e) => e.key === "Enter" && choose(c)} className="cursor-pointer transition-colors hover:bg-muted/70">
                          <Td><span className="block font-medium">{c.country}</span><span className="code whitespace-nowrap text-subtle">{position(c.latitude, c.longitude)}</span></Td>
                          <Td><Risk level={c.risk_level} /></Td>
                          <Td className="text-right font-medium">{percent(c.probability)}</Td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </Load>
              </Panel>
            )}
          </div>
          <Callout tone="info" className="mt-4">
            A model score is not the certain probability of an ignition. It ranks sample cells by how closely current climate and vegetation match historical fire months (2016–2021). Review <Link to="/ai" className="font-medium text-info-text underline underline-offset-4">AI Analytics</Link> for calibration and error rates, or inspect <Link to={region ? `/vegetation?region=${region}` : "/vegetation"} className="font-medium text-info-text underline underline-offset-4">Vegetation Analysis</Link> for fuel state.
          </Callout>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Panel title={t("Forecast timeline")} note={`${forecast.data?.region ?? "Global"}`}><Load q={forecast} kind="chart" height={270}>{() => <Chart option={timeline} height={270} label={t("Forecast timeline")} />}</Load></Panel>
            <Panel title={t("Risk distribution over time")} note={t("Cells above Low, by target month")}><Load q={forecast} kind="chart" height={270}>{() => <Chart option={mix} height={270} label={t("Risk distribution over time")} />}</Load></Panel>
            <Panel title={t("Important risk factors")} note={`ROC-AUC (${number(models.data?.importance.rows)})`}><Load q={models} kind="chart" height={300}>{() => <Chart option={factors} height={300} label={t("Important risk factors")} />}</Load></Panel>
            <Panel title={t("What the factors cover")}><Facts items={[["Temperature", "ERA5-Land mean, NASA POWER maximum"], ["Humidity", "Relative humidity, dew point, vapour pressure deficit"], ["Wind speed", "NASA POWER at 2 m"], ["Rainfall and dryness", "1, 3 and 12 month rain, dry days, soil moisture"], ["Vegetation condition", "NDVI, its change and its anomaly"], ["Hotspot density", "Fire pixels in the last three months"], ["Historical fire activity", "Same month in earlier years, 12 month burned area"], ["Land cover", "Vegetation and forest share, MCD12Q1"]]} /></Panel>
          </div>
        </>
      )}
    </>
  );
}

function CellPanel({ id, onClose }: { id: number; onClose: () => void }) {
  const q = useCell(id), can = useCan("analyst"), open = useAuth((s) => s.setDialog), accounts = useAuth((s) => s.accounts), { t } = useT();
  const run = useMutation({ mutationFn: () => send<PredictionResult>("POST", "/predictions", { region_id: id }), onSuccess: (r) => toast.success(`Prediction stored: ${r.risk}, score ${percent(r.probability)}`), onError: (e) => toast.error(e.message) });
  useEffect(() => run.reset(), [id]); // eslint-disable-line
  const d = q.data;
  const chart = useCallback((p: Palette) => { const r = (d?.history ?? []).slice(-36); return { grid: { top: 8 }, tooltip: { valueFormatter: (v: number) => number(v, 1) }, xAxis: axisX(p, { data: r.map((x) => x.period), axisLabel: yearLabel(r.length) }), yAxis: axisY(p, { splitNumber: 2 }), series: [{ type: "bar", name: "Fire density", data: r.map((x) => x.fire_density), itemStyle: { color: p.fire, borderRadius: [2, 2, 0, 0] } }] }; }, [d]);
  return (
    <Panel title={d?.cell.country ?? t("Loading...")} note={d && <span className="code">{position(d.cell.latitude, d.cell.longitude)}</span>} action={<Button size="sm" variant="outline" onClick={onClose}>{t("Back to list")}</Button>} className="scroll-slim beside lg:overflow-y-auto">
      {q.error ? <p className="text-danger-text">{q.error.message}</p> : !d ? <Skeleton className="h-96" /> : (
        <>
          <div className="flex items-end justify-between gap-4">
            <div><p className="text-xs font-semibold uppercase tracking-wider text-subtle">{t("Predicted risk")}</p><p className="mt-1 text-lg"><Risk level={run.data?.risk_level ?? d.cell.risk_level} /></p></div>
            <div className="text-right"><p className="text-xs font-semibold uppercase tracking-wider text-subtle">{t("Confidence")}</p><p className="num font-hero mt-1 text-xl font-bold">{percent(run.data?.confidence ?? d.confidence)}</p></div>
          </div>
          <Facts className="mt-2" items={[[t("Fire score"), percent(run.data?.probability ?? d.cell.probability, 1)], [t("Expected density"), `${number(run.data?.expected_density ?? d.cell.expected_density, 1)} / 1,000 km²`], [t("Max temperature"), d.history.at(-1)?.temperature_max_c == null ? t("No data") : `${number(d.history.at(-1)!.temperature_max_c, 1)} °C`], [t("Relative humidity"), d.cell.relative_humidity == null ? t("No data") : `${number(d.cell.relative_humidity)}%`], [t("Rain this month"), d.cell.rainfall_mm == null ? t("No data") : `${number(d.cell.rainfall_mm)} mm`], ["NDVI", `${number(d.cell.ndvi, 2)}, anomaly ${number(d.cell.ndvi_anomaly, 1)}`], [t("Population"), compact(d.cell.population)]]} />
          {accounts && <Button className="mt-3 w-full" disabled={run.isPending} onClick={() => (can ? run.mutate() : open(true))}>{run.isPending ? <LoaderCircle className="animate-spin" /> : <Play />}{can ? t("Run the models again") : t("Sign in to run the models")}</Button>}
          {run.data && <p className="mt-2 text-xs text-subtle">Calculated in {number(run.data.duration_ms)} ms from {month(run.data.input_period)} inputs and stored as prediction #{run.data.id}.</p>}
          <h3 className="mt-5 text-xs font-semibold uppercase tracking-wider text-subtle">{t("What moves this prediction")}</h3>
          <p className="mb-2 text-xs text-subtle">{t("Effect on XGBoost log-odds: left (−) lowers risk, right (+) raises risk.")}</p>
          {(run.data?.factors ?? d.factors) ? <Effects items={run.data?.factors ?? d.factors!} /> : <p className="text-sm text-subtle">The inference service is not available.</p>}
          <h3 className="mb-1 mt-5 text-xs font-semibold uppercase tracking-wider text-subtle">Fire density, {monthShort(d.history.at(-36)!.period)} to {monthShort(d.history.at(-1)!.period)}</h3>
          <Chart option={chart} height={140} label="Fire density in the last 36 months" />
        </>
      )}
    </Panel>
  );
}

function Effects({ items }: { items: Factor[] }) {
  const max = Math.max(...items.map((f) => Math.abs(f.effect)), 0.01);
  return (
    <div className="num">
      <div className="mb-1 grid grid-cols-[minmax(0,1fr)_minmax(72px,104px)_44px] items-center gap-2 text-[11px] font-medium text-subtle">
        <span>Factor</span>
        <span className="flex justify-between px-1"><span>− Lower</span><span>0</span><span>+ Raise</span></span>
        <span className="text-right">Effect</span>
      </div>
      <ul className="grid gap-1.5 text-sm">
        {items.filter((f) => Math.abs(f.effect) >= 0.005).map((f) => (
          <li key={f.name} className="grid grid-cols-[minmax(0,1fr)_minmax(72px,104px)_44px] items-center gap-2">
            <span className="truncate text-xs font-medium" title={f.name}>{f.name}</span>
            <span className="relative h-3 rounded-[3px] bg-muted">
              <span aria-hidden className="absolute inset-y-0 left-1/2 z-10 w-px -translate-x-1/2 bg-foreground/35" />
              <span
                className="absolute inset-y-0 rounded-[3px]"
                style={{
                  width: `${(50 * Math.abs(f.effect)) / max}%`,
                  [f.effect >= 0 ? "left" : "right"]: "50%",
                  background: f.effect >= 0 ? "var(--fire)" : "var(--data)",
                }}
              />
            </span>
            <span className="code text-right text-xs">{f.effect > 0 ? "+" : ""}{number(f.effect, 2)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
