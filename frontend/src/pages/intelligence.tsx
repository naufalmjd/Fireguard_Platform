import { HexagonLayer } from "@deck.gl/aggregation-layers";
import type { Layer } from "@deck.gl/core";
import { ScatterplotLayer } from "@deck.gl/layers";
import { useMutation } from "@tanstack/react-query";
import { Clock, Flame, LoaderCircle, Play, Radar } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { axisX, axisY, Chart, type Palette } from "@/components/charts/chart";
import { Empty, Facts, Load, PageHeader, Panel, Table, Td, Th } from "@/components/common";
import { Legend, useLabels } from "@/components/map/fire-map";
import { MapView } from "@/components/map/map-view";
import { RegionSelect } from "@/components/region-select";
import { Button } from "@/components/ui/button";
import { Segmented, Slider } from "@/components/ui/controls";
import { Label } from "@/components/ui/input";
import { TermTip } from "@/components/ui/overlay";
import { useAnomalies, useClusters, usePoints, useStats } from "@/hooks/queries";
import { send } from "@/lib/api";
import { compact, day, month, number, percent, position } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useAuth, useCan } from "@/store/auth";
import { useUi } from "@/store/ui";
import type { Anomaly, Cluster, ClusterRun, Point } from "@/types";

const BINS = [[10, 14], [15, 19], [20, 29], [30, 49], [50, 99], [100, 199], [200, Infinity]] as const;

export default function Intelligence() {
  const accounts = useAuth((s) => s.accounts), { t } = useT();
  const [view, setView] = useState<"clusters" | "density" | "anomalies">("clusters"), [picked, setPicked] = useState<Cluster | null>(null), [target, setTarget] = useState<{ latitude: number; longitude: number; zoom: number; key: number } | null>(null), [zoom, setZoom] = useState(1);
  const clusters = useClusters(), stats = useStats(), anomalies = useAnomalies(), points = usePoints({}, view === "density"), base = useUi((s) => s.baseMap), theme = useUi((s) => s.dark), lit = base === "auto" ? theme : base !== "light", labels = useLabels(true, zoom, true);
  const recent = useMemo(() => anomalies.data?.items.filter((a) => a.period === anomalies.data!.latest_period) ?? [], [anomalies.data]);

  const layers = useMemo<Layer[]>(() => {
    const l: Layer[] = [];
    if (view === "clusters" && clusters.data) l.push(new ScatterplotLayer<Cluster>({ id: "clusters", data: [...clusters.data.items].reverse(), getPosition: (c) => [c.longitude, c.latitude], getRadius: (c) => 5000 * Math.sqrt(c.detections), radiusMinPixels: 3, radiusMaxPixels: 42, getFillColor: (c) => (c.id === picked?.id ? [60, 199, 201, 190] : lit ? [240, 148, 54, 90] : [194, 94, 20, 85]), getLineColor: (c) => (c.id === picked?.id ? [60, 199, 201, 255] : lit ? [245, 178, 108, 245] : [148, 76, 14, 240]), stroked: true, lineWidthMinPixels: 1.4, pickable: true, updateTriggers: { getFillColor: [picked?.id, lit], getLineColor: [picked?.id, lit] } }));
    if (view === "density" && points.data) l.push(new HexagonLayer<Point>({ id: "density", data: points.data.rows, getPosition: (r) => [r[1], r[2]], radius: 60000, coverage: 0.94, opacity: 0.85, gpuAggregation: false, colorScaleType: "quantile", colorRange: lit ? [[72, 66, 70], [120, 86, 54], [169, 111, 53], [240, 148, 54], [248, 198, 138], [255, 238, 216]] : [[242, 211, 174], [226, 160, 92], [208, 126, 52], [180, 90, 20], [130, 66, 14], [82, 38, 8]], pickable: true }));
    if (view === "anomalies") l.push(new ScatterplotLayer<Anomaly>({ id: "anomalies", data: recent, getPosition: (a) => [a.longitude, a.latitude], getRadius: 40000, radiusMinPixels: 8, radiusMaxPixels: 26, getFillColor: [60, 199, 201, 120], getLineColor: lit ? [60, 199, 201, 255] : [13, 107, 112, 255], stroked: true, lineWidthMinPixels: 2, pickable: true }));
    return [...l, ...labels];
  }, [view, clusters.data, points.data, recent, picked, labels, lit]);

  const heat = useCallback((p: Palette) => {
    const d = Object.entries(stats.data?.hourly ?? {}).slice(-14), max = Math.max(1, ...d.flatMap(([, v]) => v));
    return { grid: { left: 4, right: 8, top: 4, bottom: 4 }, tooltip: { trigger: "item", formatter: (x: { value: number[] }) => `<b>${day(d[x.value[1]][0])}, ${String(x.value[0]).padStart(2, "0")}:00 UTC</b><br>${number(x.value[2])} detections` }, visualMap: { show: false, min: 0, max, inRange: { color: p.ramp } },
      xAxis: axisX(p, { data: Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0")), axisLabel: { interval: 2 } }), yAxis: axisX(p, { data: d.map(([k]) => new Date(k).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })), inverse: true }),
      series: [{ type: "heatmap", data: d.flatMap(([, v], y) => v.map((n, x) => [x, y, n])), itemStyle: { borderColor: p.surface, borderWidth: 2, borderRadius: 3 } }] };
  }, [stats.data]);

  const bars = (labels: string[], values: number[]) => (p: Palette) => ({ tooltip: { axisPointer: { type: "shadow" }, valueFormatter: (v: number) => number(v) }, xAxis: axisX(p, { data: labels, axisLabel: { hideOverlap: false, interval: 0, fontSize: 12 } }), yAxis: axisY(p), series: [{ type: "bar", data: values, barWidth: "68%", itemStyle: { color: p.fire, borderRadius: [4, 4, 0, 0] } }] });
  const sizes = useMemo(() => bars(BINS.map(([a, b]) => (b === Infinity ? `${a}+` : `${a} to ${b}`)), BINS.map(([a, b]) => (clusters.data?.sizes ?? []).filter((s) => s >= a && s <= b).length)), [clusters.data]);
  const power = useMemo(() => bars((stats.data?.frp_distribution ?? []).map((x) => x.label.replace(" or more", "+")), (stats.data?.frp_distribution ?? []).map((x) => x.count)), [stats.data]);

  const c = clusters.data, top = c?.items[0], big = c && Math.max(...c.sizes), peak = useMemo(() => { const t = Array.from({ length: 24 }, (_, h) => Object.values(stats.data?.hourly ?? {}).reduce((a, v) => a + v[h], 0)); return t.indexOf(Math.max(...t)); }, [stats.data]);
  const go = (x: Cluster) => { setView("clusters"); setPicked(x); setTarget({ latitude: x.latitude, longitude: x.longitude, zoom: 6.5, key: Date.now() }); };

  return (
    <>
      <PageHeader title={t("Hotspot Intelligence")} description={t("Where detections concentrate spatially, when passes peak, and which cells behave unusually.")} />

      {/* Scannable Insight Summary Cards instead of dense text block */}
      {c && stats.data && top && (
        <section aria-label="Clustering highlights" className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="plate rounded-xl p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-subtle"><Radar className="size-3.5 text-primary" /><TermTip term={t("DBSCAN clusters")} explanation="Density-Based Spatial Clustering groups nearby fire detections within 5 km that contain at least 10 active points." /></p>
            <p className="num font-hero mt-1.5 text-2xl font-bold">{number(c.total)}</p>
            <p className="mt-0.5 text-xs text-subtle">{percent(c.clustered / c.detections)}</p>
          </div>
          <div className="plate-hero rounded-xl p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-fire-text"><Flame className="size-3.5" />{t("Strongest cluster")}</p>
            <button type="button" onClick={() => go(top)} className="mt-1.5 block truncate text-left text-lg font-bold underline decoration-fire/60 underline-offset-4 hover:text-fire-text">
              {top.country ?? t("Coastal waters")}
            </button>
            <p className="num mt-0.5 text-xs text-subtle">{number(top.detections)} · {number(top.frp_total)} MW</p>
          </div>
          <div className="plate rounded-xl p-3.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-subtle">{t("Largest single cluster")}</p>
            <p className="num font-hero mt-1.5 text-2xl font-bold">{number(big)}</p>
            <p className="mt-0.5 text-xs text-subtle">{t("Detections inside one perimeter")}</p>
          </div>
          <div className="plate rounded-xl p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-subtle"><Clock className="size-3.5" />{t("Peak arrival hour")}</p>
            <p className="code mt-1.5 text-xl font-bold">{String(peak).padStart(2, "0")}:00 UTC</p>
            <p className="mt-0.5 text-xs text-subtle">{t("Reflects fire peak & polar orbits")}</p>
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_350px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <Panel flush className="overflow-hidden">
          <MapView label="Cluster and anomaly map" className="stage" layers={layers} base={base} target={target} onZoom={setZoom}
            onPick={(i) => { if (i.layer?.id === "clusters") { setPicked(i.object as Cluster); return true; } return false; }}
            tooltip={(i) => { if (i.layer?.id === "clusters") { const x = i.object as Cluster; return `${x.country ?? t("Offshore")}\n${number(x.detections)} detections, ${number(x.frp_total)} MW`; } if (i.layer?.id === "density") return `${number((i.object as { count?: number; colorValue: number }).count ?? (i.object as { colorValue: number }).colorValue)} detections`; if (i.layer?.id === "anomalies") { const a = i.object as Anomaly; return `${a.country}\n${number(a.fire_density, 1)} fire pixels per 1,000 km²`; } return null; }}>
            <div className="absolute left-3 right-3 top-3 z-10"><Segmented label="Map view" value={view} onChange={setView} options={[{ value: "clusters", label: t("Clusters") }, { value: "density", label: t("Density") }, { value: "anomalies", label: t("Anomalies") }]} /></div>
            <Legend>{view === "clusters" ? "Circle size shows the number of detections" : view === "density" ? `${lit ? "Lighter" : "Darker"} hexagons hold more detections (~120 km wide).` : `${recent.length} sample cells flagged in ${anomalies.data ? month(anomalies.data.latest_period) : ""}`}</Legend>
          </MapView>
        </Panel>
        <Panel title={picked ? `${picked.country ?? t("Coastal waters")}` : t("Strongest clusters")} note={picked ? <span className="code">{position(picked.latitude, picked.longitude)}</span> : t("Ranked by total radiative power")} action={picked && <Button size="sm" variant="outline" onClick={() => setPicked(null)}>{t("Back to list")}</Button>} flush={!picked} className="beside overflow-hidden">
          {picked ? (
            <Facts items={[["Detections", number(picked.detections)], ["Total power", `${number(picked.frp_total)} MW`], ["Strongest detection", `${number(picked.frp_max, 1)} MW`], ["Extent", `${number(picked.extent_km, 1)} km across`], ["Density", `${number(picked.density, 2)} detections / km²`], ["First seen", <span className="code">{picked.first.slice(0, 16)} UTC</span>], ["Last seen", <span className="code">{picked.last.slice(0, 16)} UTC</span>]]} />
          ) : (
            <Load q={clusters} kind="table" height={430}>
              {(d) => (
                <Table className="mt-2 max-h-[470px] overflow-y-auto lg:max-h-[calc(100%-12px)]" head={<><Th>Country</Th><Th className="text-right">Count</Th><Th className="text-right">MW</Th><Th className="text-right">km</Th></>}>
                  {d.items.slice(0, 60).map((x) => (
                    <tr key={x.id} tabIndex={0} onClick={() => go(x)} onKeyDown={(e) => e.key === "Enter" && go(x)} className="cursor-pointer transition-colors hover:bg-muted/70">
                      <Td className="max-w-32 truncate font-medium">{x.country ?? "Offshore"}</Td>
                      <Td className="text-right">{number(x.detections)}</Td>
                      <Td className="text-right">{compact(x.frp_total)}</Td>
                      <Td className="text-right">{number(x.extent_km, 1)}</Td>
                    </tr>
                  ))}
                </Table>
              )}
            </Load>
          )}
        </Panel>
        {accounts && <Rerun className="lg:col-span-2" />}
        <Panel title={t("Detections by day and hour")} note={t("Coordinated Universal Time")} className="lg:col-span-2">
          <Load q={stats} kind="chart" height={150}>
            {(d) => <Chart option={heat} height={Math.max(130, 46 * Math.min(14, Object.keys(d.hourly).length) + 34)} label={t("Detections by day and hour")} />}
          </Load>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title={t("Cluster size")} note={t("Number of clusters by detections inside")}><Load q={clusters} kind="chart">{() => <Chart option={sizes} label={t("Cluster size")} />}</Load></Panel>
        <Panel title={t("Radiative power")} note={t("Number of detections by power in MW")}><Load q={stats} kind="chart">{() => <Chart option={power} label={t("Radiative power")} />}</Load></Panel>
        <Panel title={t("Unusual months in sample cells")} note={t("Isolation Forest, most recent first. A flag marks a rare combination of fire and weather, not a confirmed disaster.")} flush className="lg:col-span-2">
          <Load q={anomalies} kind="table">
            {(d) => (
              <Table
                className="mt-2 max-h-96 overflow-y-auto"
                head={
                  <>
                    <Th>Country</Th>
                    <Th>Position</Th>
                    <Th>Month</Th>
                    <Th className="text-right">Fire density</Th>
                    <Th className="text-right"><TermTip term="VPD (kPa)" explanation="Vapour Pressure Deficit measures atmospheric dryness in kilopascals. Higher values dry out vegetation fuel rapidly." /></Th>
                    <Th className="text-right">Burned (km²)</Th>
                    <Th className="text-right"><TermTip term="Score" explanation="Isolation Forest anomaly score. Higher scores indicate rarer fire-climate combinations." /></Th>
                  </>
                }
              >
                {d.items.map((a) => (
                  <tr key={`${a.region_id}${a.period}`} tabIndex={0} className="cursor-pointer transition-colors hover:bg-muted/70" onClick={() => { setView("anomalies"); setTarget({ latitude: a.latitude, longitude: a.longitude, zoom: 5, key: Date.now() }); scrollTo({ top: 0, behavior: "smooth" }); }}>
                    <Td className="font-medium">{a.country}</Td>
                    <Td className="code whitespace-nowrap">{position(a.latitude, a.longitude)}</Td>
                    <Td className="whitespace-nowrap">{month(a.period)}</Td>
                    <Td className="text-right">{number(a.fire_density, 1)}</Td>
                    <Td className="text-right">{number(a.vpd_kpa, 2)}</Td>
                    <Td className="text-right">{number(a.burned_km2, 1)}</Td>
                    <Td className="text-right">{number(a.score, 3)}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </Load>
        </Panel>
      </div>
    </>
  );
}

function Rerun({ className }: { className?: string }) {
  const [eps, setEps] = useState(5), [min, setMin] = useState(10), [region, setRegion] = useState<number | null>(null), can = useCan("analyst"), open = useAuth((s) => s.setDialog);
  const run = useMutation({ mutationFn: () => send<ClusterRun>("POST", "/clusters/run", { eps_km: eps, min_samples: min, region_id: region }) });
  return (
    <Panel title="Compare days with your own settings" note="Runs DBSCAN separately on each stored day without overwriting saved clusters." className={className}>
      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="grid content-start gap-4">
          <div><Label>Region</Label><RegionSelect value={region} onChange={setRegion} /></div>
          <div><p className="flex justify-between text-sm font-medium">Search radius<span className="num font-semibold">{eps} km</span></p><Slider min={1} max={25} step={1} value={[eps]} onChange={([v]) => setEps(v)} labels={["Search radius in km"]} /></div>
          <div><p className="flex justify-between text-sm font-medium">Minimum detections<span className="num font-semibold">{min}</span></p><Slider min={3} max={40} step={1} value={[min]} onChange={([v]) => setMin(v)} labels={["Minimum detections"]} /></div>
          <Button onClick={() => (can ? run.mutate() : open(true))} disabled={run.isPending}>{run.isPending ? <LoaderCircle className="animate-spin" /> : <Play />}{can ? "Run clustering" : "Sign in to run"}</Button>
        </div>
        {run.data ? (
          <div className={cn("min-w-0", run.isPending && "opacity-50")}>
            <Table head={<><Th>Day</Th><Th className="text-right">Detections</Th><Th className="text-right">Clusters</Th><Th className="text-right">In clusters</Th><Th className="text-right">Median size</Th><Th className="text-right">Largest</Th></>}>
              {run.data.days.map((d) => <tr key={d.date}><Td className="whitespace-nowrap font-medium">{day(d.date)}</Td><Td className="text-right">{number(d.detections)}</Td><Td className="text-right">{number(d.clusters)}</Td><Td className="text-right">{percent(d.clustered_share)}</Td><Td className="text-right">{number(d.median_size)}</Td><Td className="text-right">{number(d.largest)}</Td></tr>)}
            </Table>
            <p className="mt-3 text-sm text-subtle">{(() => { const [a, b] = run.data.days; if (!b) return "Only one day is stored, so there is nothing to compare."; const x = b.clusters - a.clusters; return `${x === 0 ? "The number of clusters did not change" : `${number(Math.abs(x))} ${x > 0 ? "more" : "fewer"} clusters`} on ${day(b.date)} than on ${day(a.date)}. Finished in ${number(run.data.duration_ms / 1000, 1)} seconds with a radius of ${run.data.parameters.eps_km} km and at least ${run.data.parameters.min_samples} detections.`; })()}</p>
          </div>
        ) : <Empty title={run.isError ? "Clustering did not finish" : "No comparison yet"} className="rounded-lg border border-dashed">{run.isError ? run.error.message : "Choose a radius and a minimum, then run the clustering."}</Empty>}
      </div>
    </Panel>
  );
}
