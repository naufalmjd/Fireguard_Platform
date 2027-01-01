import { HeatmapLayer } from "@deck.gl/aggregation-layers";
import type { Layer, PickingInfo } from "@deck.gl/core";
import { ScatterplotLayer, TextLayer } from "@deck.gl/layers";
import { area, bbox, centerOfMass, polygon } from "@turf/turf";
import { Layers, LocateFixed, Pause, Play, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { RiskDot, RiskRing } from "@/components/common";
import { Button } from "@/components/ui/button";
import { CheckRow, Select, Slider } from "@/components/ui/controls";
import { Input, Label } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlay";
import { useBoundaries, useCells, usePoints, useRegions, type HotspotFilters } from "@/hooks/queries";
import { number, percent, position, RISK } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn, parseCoordinates } from "@/lib/utils";
import { useUi, type BaseMap } from "@/store/ui";
import type { Cell, Point } from "@/types";
import { HotspotCard } from "./hotspot-card";
import { MapView } from "./map-view";

type RGBA = [number, number, number, number];
const RISK_RGB: RGBA[] = [[59, 158, 118, 235], [232, 198, 82, 250], [240, 100, 68, 255], [224, 102, 184, 255]];
const RISK_LIGHT: RGBA[] = [[40, 133, 98, 240], [196, 138, 10, 255], [214, 69, 39, 255], [143, 36, 107, 255]];
export const riskColor = (level: number | null | undefined, dark: boolean) => (dark ? RISK_RGB : RISK_LIGHT)[level ?? 0];

/** Detection colour follows radiative power in one ember hue. Stronger is lighter on dark maps and darker on light ones. */
const EMBER = {
  dark: [[158, 94, 34], [240, 148, 54], [248, 198, 138], [255, 238, 216]],
  light: [[226, 160, 92], [194, 94, 20], [134, 64, 12], [82, 38, 8]],
};
export const frpColor = (f: number | null, dark = true): RGBA => {
  const t = Math.min(0.999, Math.log10(1 + (f ?? 0)) / 2.4), s = EMBER[dark ? "dark" : "light"], i = Math.floor(t * 3), k = t * 3 - i;
  return [0, 1, 2].map((c) => Math.round(s[i][c] + (s[i + 1][c] - s[i][c]) * k)).concat(Math.round(165 + 85 * t)) as RGBA;
};
export const frpScale = (dark: boolean) => `linear-gradient(90deg,${EMBER[dark ? "dark" : "light"].map((c) => `rgb(${c})`).join(",")})`;

/** Low risk recedes, higher levels stand out. */
export const riskSize = (c: Cell, zoom: number) => { const l = c.risk_level ?? 0; return (l ? 4.8 + l : 3) * (1 + 0.28 * Math.max(0, Math.floor(zoom) - 1)); };

export interface LayerState { hotspots: boolean; cells: boolean; low: boolean; heat: boolean; borders: boolean; labels: boolean }
export function useLabels(on: boolean, zoom: number, follow = false): Layer[] {
  const w = useBoundaries().data, theme = useUi((s) => s.dark), base = useUi((s) => s.baseMap), dark = follow && base !== "auto" ? base !== "light" : theme;
  const all = useMemo(() => (w?.features ?? []).map((f) => {
    const parts = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates, big = parts.map((c) => polygon(c)).sort((a, b) => area(b) - area(a))[0];
    return { name: f.properties.name, size: area(big) / 1e9, at: centerOfMass(big).geometry.coordinates as [number, number] };
  }), [w]);
  const step = Math.floor(zoom * 2) / 2;
  return useMemo(() => {
    if (!on) return [];
    const min = 9000 / 4 ** (step - 0.6);
    return [new TextLayer({ id: "labels", data: all.filter((d) => d.size > min), getPosition: (d) => d.at, getText: (d) => d.name, getSize: 12, getColor: dark ? [205, 214, 228, 245] : [45, 58, 80, 245], fontFamily: "Inter Variable, sans-serif", fontWeight: 600, characterSet: "auto", outlineWidth: 3, outlineColor: dark ? [9, 14, 26, 230] : [250, 249, 245, 235], fontSettings: { sdf: true }, maxWidth: 12, wordBreak: "break-word" })];
  }, [on, all, step, dark]);
}

export function Legend({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("pointer-events-none absolute bottom-3 left-11 z-10 max-w-[calc(100%-104px)] float rounded-lg border bg-raised/95 px-3 py-2 text-xs sm:text-sm", className)}>{children}</div>;
}

export function GoTo({ onGo, onRegion }: { onGo: (lat: number, lon: number) => void; onRegion: (iso3: string) => void }) {
  const [open, setOpen] = useState(false), [error, setError] = useState(""), regions = useRegions().data, { t } = useT();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const c = parseCoordinates(String(new FormData(e.currentTarget).get("xy")));
    if (!c) { setError("Write latitude, then longitude, for example -2.5, 113.9"); return; }
    onGo(c.latitude, c.longitude); setOpen(false);
  }
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); setError(""); }}>
      <PopoverTrigger asChild><Button variant="outline" size="sm" className="bg-raised"><LocateFixed />{t("Go to")}</Button></PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        <form onSubmit={submit}><Label htmlFor="xy">{t("Coordinates")}</Label><div className="flex gap-2"><Input id="xy" name="xy" placeholder="-2.5, 113.9" className="code" aria-invalid={!!error} /><Button type="submit">{t("Go to")}</Button></div>{error && <p role="alert" className="mt-1.5 text-sm text-danger-text">{error}</p>}</form>
        <Label className="mt-4">{t("Country")}</Label><Select label={t("Choose a country")} value={null} onChange={(v) => { if (v) { onRegion(v); setOpen(false); } }} options={(regions?.countries ?? []).map((c) => ({ value: c.iso3, label: c.name }))} />
      </PopoverContent>
    </Popover>
  );
}

export function FireMap({ filters = {}, className, selected, onSelect, onCountry, country, focus, initial, mode = "power" }: {
  filters?: HotspotFilters; className?: string; selected?: number | null; onSelect?: (id: number | null) => void; onCountry?: (iso3: string | null) => void; country?: string | null;
  focus?: { latitude: number; longitude: number; zoom?: number; key: number } | null; initial?: Partial<LayerState>; mode?: "power" | "risk";
}) {
  const { baseMap, setBaseMap, dark: theme } = useUi(), dark = baseMap === "auto" ? theme : baseMap !== "light", [on, setOn] = useState<LayerState>({ hotspots: true, cells: false, low: false, heat: false, borders: true, labels: true, ...initial });
  const { t } = useT();
  const pts = usePoints(filters, on.hotspots), cells = useCells().data, world = useBoundaries().data;
  const [zoom, setZoom] = useState(1), [own, setOwn] = useState<{ latitude: number; longitude: number; zoom?: number; key: number } | null>(null), [picked, setPicked] = useState<{ kind: "hotspot"; id: number; latitude: number; longitude: number } | { kind: "cell"; cell: Cell } | null>(null);
  const [span, setSpan] = useState<[number, number] | null>(null), [playing, setPlaying] = useState(false), [box, setBox] = useState<{ box: [number, number, number, number]; key: string } | null>(null);
  const rows = pts.data?.rows;

  // Pre-bucket detections by integer hour offset so time-slider playback is O(window) instead of scanning 130,000 rows every frame
  const { last, buckets } = useMemo(() => {
    if (!rows?.length) return { last: 0, buckets: [] as Point[][] };
    let maxH = 0;
    for (let i = 0; i < rows.length; i++) if (rows[i][5] > maxH) maxH = rows[i][5];
    const b: Point[][] = Array.from({ length: Math.ceil(maxH) + 2 }, () => []);
    for (let i = 0; i < rows.length; i++) b[Math.max(0, Math.floor(rows[i][5]))].push(rows[i]);
    return { last: Math.ceil(maxH), buckets: b };
  }, [rows]);

  useEffect(() => setSpan(null), [last]);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setSpan((s) => { const w = 3, a = s ? s[0] + 1 : 0; return a + w > last + 1 ? [0, w] : [a, a + w]; }), 550);
    return () => clearInterval(t);
  }, [playing, last]);

  const shown = useMemo(() => {
    if (!rows) return [];
    if (!span) return rows;
    const out: Point[] = [], lo = Math.max(0, Math.floor(span[0])), hi = Math.min(buckets.length - 1, Math.ceil(span[1]));
    for (let h = lo; h <= hi; h++) {
      const bucket = buckets[h];
      for (let j = 0; j < bucket.length; j++) {
        const t = bucket[j][5];
        if (t >= span[0] && t < span[1]) out.push(bucket[j]);
      }
    }
    return out;
  }, [rows, buckets, span]);

  const zoomTo = (iso: string) => { const f = world?.features.find((x) => x.properties.iso3 === iso); if (f) { const b = bbox(f) as [number, number, number, number]; if (b[2] - b[0] < 200) setBox({ box: b, key: iso + Date.now() }); else { const c = centerOfMass(f).geometry.coordinates; setOwn({ longitude: c[0], latitude: c[1], zoom: 2.2, key: Date.now() }); } } };
  useEffect(() => { if (country && world) zoomTo(country); }, [country, world]); // eslint-disable-line
  const labels = useLabels(on.labels, zoom, true), selectedId = selected ?? (picked?.kind === "hotspot" ? picked.id : null);

  const layers = useMemo(() => {
    const out: Layer[] = [];
    if (on.heat && cells) out.push(new HeatmapLayer<Cell>({ id: "heat", data: cells.items, getPosition: (c) => [c.longitude, c.latitude], getWeight: (c) => Math.log1p(c.expected_density ?? 0), radiusPixels: 46, intensity: 1.1, threshold: 0.04, opacity: 0.7, colorRange: dark ? [[45, 66, 98], [90, 69, 55], [169, 111, 53], [240, 148, 54], [248, 198, 138], [255, 238, 216]] : [[214, 220, 226], [242, 211, 174], [226, 160, 92], [194, 94, 20], [134, 64, 12], [82, 38, 8]] }));
    if (on.hotspots && mode === "power") out.push(new ScatterplotLayer<Point>({ id: "glow", data: shown.filter((r) => (r[3] ?? 0) >= 60), getPosition: (r) => [r[1], r[2]], getFillColor: dark ? [246, 196, 136, 28] : [194, 94, 20, 28], getRadius: (r) => 900 * Math.sqrt(r[3] ?? 1), radiusMinPixels: 5, radiusMaxPixels: 30 }));
    if (on.hotspots) out.push(new ScatterplotLayer<Point>({ id: "hotspots", data: shown, getPosition: (r) => [r[1], r[2]], getFillColor: (r) => (mode === "risk" ? (r[4] == null ? [148, 163, 184, 95] : riskColor(r[4], dark)) : frpColor(r[3], dark)), getRadius: (r) => 180 + 60 * Math.sqrt(r[3] ?? 1), radiusMinPixels: zoom < 3 ? 1.1 : 2.2, radiusMaxPixels: 14, pickable: true, updateTriggers: { getFillColor: [mode, dark] } }));
    if (on.cells && cells) out.push(new ScatterplotLayer<Cell>({ id: "cells", data: cells.items.filter((c) => on.low || (c.risk_level ?? 0) > 0).reverse(), getPosition: (c) => [c.longitude, c.latitude], getFillColor: (c) => [...riskColor(c.risk_level, dark).slice(0, 3), 40] as RGBA, getRadius: (c) => 1.35 * riskSize(c, zoom), radiusUnits: "pixels", stroked: true, getLineColor: (c) => riskColor(c.risk_level, dark), getLineWidth: (c) => ((c.risk_level ?? 0) ? 2.4 : 1.2), lineWidthUnits: "pixels", pickable: true, updateTriggers: { getRadius: Math.floor(zoom), getFillColor: dark, getLineColor: dark } }));
    const sel = rows?.find((r) => r[0] === selectedId);
    if (sel) out.push(new ScatterplotLayer<Point>({ id: "selected", data: [sel], getPosition: (r) => [r[1], r[2]], filled: false, stroked: true, getLineColor: dark ? [255, 255, 255, 255] : [11, 16, 32, 255], lineWidthMinPixels: 3, getRadius: 900, radiusMinPixels: 11 }));
    return [...out, ...labels];
  }, [on, cells, shown, rows, selectedId, labels, Math.floor(zoom), mode, dark]); // eslint-disable-line

  function pick(i: PickingInfo) {
    if (i.layer?.id === "hotspots") { const r = i.object as Point; setPicked({ kind: "hotspot", id: r[0], longitude: r[1], latitude: r[2] }); onSelect?.(r[0]); return true; }
    if (i.layer?.id === "cells") { setPicked({ kind: "cell", cell: i.object as Cell }); return true; }
    return false;
  }
  const close = () => { setPicked(null); onSelect?.(null); };
  const chosen = selected != null && (picked?.kind !== "hotspot" || picked.id !== selected) ? rows?.find((r) => r[0] === selected) : null;
  const popup = chosen ? { latitude: chosen[2], longitude: chosen[1], onClose: close, content: <HotspotCard id={chosen[0]} onClose={close} /> }
    : picked?.kind === "hotspot" ? { latitude: picked.latitude, longitude: picked.longitude, onClose: close, content: <HotspotCard id={picked.id} onClose={close} /> }
    : picked?.kind === "cell" ? { latitude: picked.cell.latitude, longitude: picked.cell.longitude, onClose: close, content: <CellCard cell={picked.cell} onClose={close} /> } : null;
  const at = (h: number) => (pts.data?.start ? new Date(Date.parse(pts.data.start) + h * 3600e3).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : "");
  const target = [focus, own].filter(Boolean).sort((a, b) => b!.key - a!.key)[0];

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <MapView label="World map with fire detections" className="min-h-0 grow" layers={layers} base={baseMap} borders={on.borders} onPick={pick} onZoom={setZoom} onCountry={onCountry ? (c) => { setPicked(null); onCountry(c); } : undefined} country={country} target={target} bounds={box} popup={popup}
        tooltip={(i) => (i.layer?.id === "cells" ? `${(i.object as Cell).country}\nPredicted risk: ${RISK[(i.object as Cell).risk_level ?? 0]}` : i.layer?.id === "hotspots" ? `${number((i.object as Point)[3], 1)} MW\nSelect for details` : null)}>
        <div className="absolute left-3 right-3 top-3 z-10 flex flex-wrap items-start gap-2">
          <Popover>
            <PopoverTrigger asChild><Button variant="outline" size="sm" className="bg-raised"><Layers />{t("Layers")}</Button></PopoverTrigger>
            <PopoverContent align="start" className="w-72">
              <Label>{t("Base map")}</Label>
              <Select label={t("Base map")} value={baseMap} onChange={(v) => setBaseMap(v as BaseMap)} options={[{ value: "auto", label: t("Follow theme") }, { value: "light", label: t("Light") }, { value: "dark", label: t("Dark") }, { value: "satellite", label: t("Satellite, NASA Blue Marble") }, { value: "terrain", label: t("Terrain and sea floor") }]} />
              <p className="mb-0.5 mt-4 text-sm font-medium">{t("Show")}</p>
              {([["hotspots", "Fire detections"], ["cells", "Predicted risk, Moderate and above"], ["low", "Include low-risk cells"], ["heat", "Fire risk heatmap"], ["borders", "Country borders"], ["labels", "Country names"]] as const).map(([k, l]) => <CheckRow key={k} className={k === "low" ? "ml-6" : ""} checked={on[k]} onChange={(v) => setOn((s) => ({ ...s, [k]: v, ...(k === "low" && v ? { cells: true } : {}) }))}>{t(l)}</CheckRow>)}
            </PopoverContent>
          </Popover>
          <GoTo onGo={(latitude, longitude) => setOwn({ latitude, longitude, zoom: 6, key: Date.now() })} onRegion={(iso) => { zoomTo(iso); onCountry?.(iso); }} />
          <span role="status" className="ml-auto rounded-md border bg-raised px-3 py-1.5 text-xs font-medium sm:text-sm max-sm:hidden short:hidden">
            {!on.hotspots ? t("Detections hidden") : pts.isPending ? t("Loading detections...") : pts.isError ? t("Detections unavailable") : `${number(shown.length)} ${t("Detections").toLowerCase()}${pts.data!.total > rows!.length ? ` / ${number(pts.data!.total)}` : ""}`}
          </span>
        </div>
        <Legend>
          {on.hotspots && mode === "power" && <div className="flex items-center gap-2"><span>{t("Detections")}<span className="max-sm:hidden short:hidden">, {t("Radiative power").toLowerCase()}</span></span><span className="text-subtle">{t("Low")}</span><span className="h-2 w-14 rounded-sm sm:w-22" style={{ background: frpScale(dark) }} /><span className="text-subtle">{t("High")}</span></div>}
          {(on.cells || on.heat || mode === "risk") && <div className="mt-0.5 flex flex-wrap gap-x-3">{on.cells && <span>{t("Predicted")}</span>}{RISK.map((r, i) => (i || on.low || on.heat || mode === "risk") && <span key={r} className="flex items-center gap-1.5">{on.cells ? <RiskRing level={i} /> : <RiskDot level={i} />}{t(r)}</span>)}</div>}
        </Legend>
      </MapView>
      {on.hotspots && last > 0 && (
        <div className="flex items-center gap-3 border-t bg-surface px-3 py-2 text-sm short:py-1">
          <Button variant="ghost" size="iconSm" aria-label={playing ? "Pause" : "Play detections over time"} onClick={() => setPlaying(!playing)}>{playing ? <Pause /> : <Play />}</Button>
          <Slider min={0} max={last + 1} step={1} value={span ?? [0, last + 1]} onChange={(v) => { setPlaying(false); setSpan(v[0] === 0 && v[1] === last + 1 ? null : [v[0], v[1]]); }} labels={["Start time", "End time"]} />
          <span className="num shrink-0 text-right text-xs leading-tight sm:hidden">{number(shown.length)}<span className="block text-subtle">{pts.data!.total > shown.length ? `of ${number(pts.data!.total)}` : "detections"}</span></span>
          <span className="code shrink-0 whitespace-nowrap text-right max-sm:hidden">{at(span?.[0] ?? 0)} to {at(span?.[1] ?? last + 1)}</span>
        </div>
      )}
    </div>
  );
}

export function CellCard({ cell: c, onClose }: { cell: Cell; onClose: () => void }) {
  const { t } = useT();
  return (
    <div className="w-[min(80vw,295px)] p-4">
      <div className="flex items-start justify-between gap-3">
        <div><p className="font-semibold">{c.country}</p><p className="code text-subtle">{position(c.latitude, c.longitude)}</p></div>
        <button type="button" onClick={onClose} aria-label={t("Close")} className="-mr-1.5 -mt-1.5 reach grid size-9 shrink-0 place-items-center rounded-md text-subtle transition-colors hover:bg-muted hover:text-foreground"><X className="size-4" /></button>
      </div>
      <dl className="mt-2 text-sm [&>div]:flex [&>div]:justify-between [&>div]:gap-3 [&>div]:border-b [&>div]:py-1.5 [&>div:last-child]:border-0 [&_dt]:text-xs [&_dt]:font-medium [&_dt]:uppercase [&_dt]:tracking-wide [&_dt]:text-subtle [&_dd]:font-medium">
        <div><dt>{t("Predicted risk")}</dt><dd className="flex items-center gap-2"><RiskDot level={c.risk_level ?? 0} />{t(RISK[c.risk_level ?? 0])}</dd></div>
        <div><dt>{t("Model score")}</dt><dd>{percent(c.probability)}</dd></div>
        <div><dt>{t("Expected density")}</dt><dd>{number(c.expected_density, 1)} / 1,000 km²</dd></div>
        <div><dt>{t("Population")}</dt><dd>{number(c.population)}</dd></div>
      </dl>
    </div>
  );
}
