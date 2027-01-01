import { bbox } from "@turf/turf";
import { MoveHorizontal } from "lucide-react";
import * as maplibregl from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { Facts, PageHeader, Panel, Status } from "@/components/common";
import { GoTo } from "@/components/map/fire-map";
import { GIBS, hasWebGL, reduceMotion } from "@/components/map/map-view";
import { CheckRow, Segmented, Select } from "@/components/ui/controls";
import { Input, Label } from "@/components/ui/input";
import { useBoundaries, useClusters } from "@/hooks/queries";
import { day, position } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useUi } from "@/store/ui";

interface Product { id: string; name: string; satellite: string; sensor: string; resolution: string; use: string; from: string; to?: string }
const PRODUCTS: Product[] = [
  { id: "VIIRS_NOAA20_CorrectedReflectance_TrueColor", name: "True colour, NOAA-20", satellite: "NOAA-20", sensor: "VIIRS", resolution: "375 m bands, served at 250 m", use: "Smoke, clouds and land as the eye sees them", from: "2018-01-05" },
  { id: "VIIRS_NOAA20_CorrectedReflectance_BandsM11-I2-I1", name: "Burn scars, NOAA-20", satellite: "NOAA-20", sensor: "VIIRS, bands M11, I2, I1", resolution: "375 m and 750 m bands, served at 250 m", use: "Burned land looks red or brown, vegetation green", from: "2018-01-05" },
  { id: "MODIS_Aqua_CorrectedReflectance_TrueColor", name: "True colour, Aqua", satellite: "Aqua", sensor: "MODIS", resolution: "250 m", use: "Long daily record for comparing years", from: "2002-07-03" },
  { id: "MODIS_Aqua_CorrectedReflectance_Bands721", name: "Burn scars, Aqua", satellite: "Aqua", sensor: "MODIS, bands 7, 2, 1", resolution: "250 m and 500 m bands, served at 250 m", use: "Burned land looks red or brown, vegetation green", from: "2002-07-03" },
];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const shift = (s: string, days: number) => iso(new Date(Date.parse(s) + days * 864e5));
const today = iso(new Date());
const yesterday = iso(new Date(Date.now() - 36 * 3600e3));
type Side = { product: string; date: string };
type Tile = "loading" | "ready" | "error";

/** Initializes a MapLibre WebGL instance only when `enabled` is true, freeing GPU resources in Single Image mode. */
function useImagery(
  box: React.RefObject<HTMLDivElement | null>,
  side: Side,
  borders: boolean,
  status: (s: Tile) => void,
  enabled = true,
  initialView?: () => { center: [number, number]; zoom: number },
) {
  const map = useRef<maplibregl.Map | null>(null), [ready, setReady] = useState(false), world = useBoundaries().data;
  useEffect(() => {
    if (!hasWebGL || !enabled || !box.current) return;
    const init = initialView?.() ?? { center: [113.9, -1.5] as [number, number], zoom: 4.6 };
    const m = new maplibregl.Map({
      container: box.current,
      center: init.center,
      zoom: init.zoom,
      maxZoom: 11,
      minZoom: 1.5,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      style: {
        version: 8,
        sources: { countries: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
        layers: [
          { id: "bg", type: "background", paint: { "background-color": "#0a1222" } },
          { id: "borders", type: "line", source: "countries", paint: { "line-color": "#f8fafc", "line-width": 1, "line-opacity": 0.8 } },
        ],
      },
    });
    m.touchZoomRotate.disableRotation();
    m.on("load", () => setReady(true));
    m.on("error", (e) => { if ((e as unknown as { sourceId?: string }).sourceId === "image") status("error"); });
    map.current = m;
    return () => {
      setReady(false);
      m.remove();
      map.current = null;
    };
  }, [enabled]); // eslint-disable-line

  useEffect(() => { if (ready && world && map.current) (map.current.getSource("countries") as maplibregl.GeoJSONSource).setData(world); }, [ready, world]);
  useEffect(() => { if (ready && map.current) map.current.setLayoutProperty("borders", "visibility", borders ? "visible" : "none"); }, [ready, borders]);
  useEffect(() => {
    if (!ready || !map.current) return;
    const m = map.current;
    if (m.getLayer("image")) m.removeLayer("image");
    if (m.getSource("image")) m.removeSource("image");
    status("loading");
    let failed = false;
    const onError = () => { failed = true; };
    m.addSource("image", { type: "raster", tileSize: 256, maxzoom: 9, tiles: [`${GIBS}/${side.product}/default/${side.date}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`] });
    m.addLayer({ id: "image", type: "raster", source: "image" }, "borders");
    const idle = () => status(failed ? "error" : "ready");
    m.on("error", onError); m.on("idle", idle);
    return () => { m.off("error", onError); m.off("idle", idle); };
  }, [ready, side.product, side.date]); // eslint-disable-line
  return { map, ready };
}

export default function Imagery() {
  const { t } = useT();
  const latest = useUi((s) => s.range.to) ?? yesterday, start = latest < yesterday ? latest : yesterday;
  const [mode, setMode] = useState<"single" | "compare">("compare"), [a, setA] = useState<Side>({ product: PRODUCTS[1].id, date: shift(start, -60) }), [b, setB] = useState<Side>({ product: PRODUCTS[1].id, date: start });
  const [split, setSplit] = useState(50), [borders, setBorders] = useState(true), [sa, setSa] = useState<Tile>("loading"), [sb, setSb] = useState<Tile>("loading"), [view, setView] = useState({ lat: -1.5, lon: 113.9, box: "" });
  const ra = useRef<HTMLDivElement>(null), rb = useRef<HTMLDivElement>(null), wrap = useRef<HTMLDivElement>(null);

  const right = useImagery(rb, b, borders, setSb, true);
  const left = useImagery(ra, a, borders, setSa, mode === "compare", () => {
    const c = right.map.current?.getCenter();
    return c ? { center: [c.lng, c.lat], zoom: right.map.current!.getZoom() } : { center: [113.9, -1.5], zoom: 4.6 };
  });

  useEffect(() => {
    const B = right.map.current;
    if (!B) return;
    const end = () => {
      const c = B.getCenter(), x = B.getBounds();
      setView({ lat: c.lat, lon: c.lng, box: `${x.getSouth().toFixed(1)}° to ${x.getNorth().toFixed(1)}°, ${x.getWest().toFixed(1)}° to ${x.getEast().toFixed(1)}°` });
    };
    B.on("moveend", end);
    end();
    if (mode !== "compare" || !left.map.current) return () => { B.off("moveend", end); };
    const A = left.map.current;
    let busy = false;
    const sync = (from: maplibregl.Map, to: maplibregl.Map) => () => { if (busy) return; busy = true; to.jumpTo({ center: from.getCenter(), zoom: from.getZoom() }); busy = false; };
    const f = sync(A, B), g = sync(B, A);
    A.on("move", f); B.on("move", g);
    return () => { A.off("move", f); B.off("move", g); B.off("moveend", end); };
  }, [right.ready, left.ready, mode]); // eslint-disable-line

  const world = useBoundaries().data, clusters = useClusters().data;
  const go = (lat: number, lon: number, zoom = 7) => right.map.current?.flyTo({ center: [lon, lat], zoom, animate: !reduceMotion });
  const products = useMemo(() => PRODUCTS.map((p) => ({ value: p.id, label: p.name })), []);
  const fix = (s: Side): Side => { const p = PRODUCTS.find((x) => x.id === s.product)!; return { ...s, date: s.date < p.from ? p.from : s.date > today ? today : s.date }; };
  function drag(e: React.PointerEvent) { const r = wrap.current!.getBoundingClientRect(); setSplit(Math.max(2, Math.min(98, (100 * (e.clientX - r.left)) / r.width))); }
  const controls = (title: string, s: Side, set: (s: Side) => void, id: string) => (
    <div className="grid gap-3"><p className="font-semibold">{t(title)}</p>
      <div><Label>{t("Image type")}</Label><Select label={t("Image type")} value={s.product} onChange={(v) => set(fix({ ...s, product: v! }))} options={products} /></div>
      <div>
        <Label htmlFor={id}>{t("Date")}</Label>
        <Input id={id} type="date" min={PRODUCTS.find((p) => p.id === s.product)!.from} max={today} value={s.date} onChange={(e) => e.target.value && set(fix({ ...s, date: e.target.value }))} />
        {s.date > yesterday && <p className="mt-1 text-xs text-warning-text">{t("Today's imagery may still be processing on NASA GIBS, so some areas can look blank.")}</p>}
      </div></div>
  );
  const meta = (s: Side, tile: Tile) => { const p = PRODUCTS.find((x) => x.id === s.product)!; return <Facts items={[[t("Satellite"), p.satellite], ["Sensor", p.sensor], [t("Acquisition date"), day(s.date)], [t("Resolution"), p.resolution], [t("Show"), p.use], ["Geographic coverage", "Global, daily. Gaps between passes stay dark."], ["Centre", <span className="code">{position(view.lat, view.lon)}</span>], ["View", <span className="code">{view.box}</span>], [t("Processing status"), tile === "ready" ? <Status value="online" /> : tile === "loading" ? t("Loading tiles...") : <span className="text-danger-text">{t("Some tiles failed")}</span>]]} />; };
  return (
    <>
      <PageHeader title={t("Satellite Imagery")} description={t("Daily reflectance imagery served directly by NASA GIBS. Compare two dates or inspect a single pass.")}>
        <Segmented label="View" value={mode} onChange={setMode} options={[{ value: "compare", label: t("Compare") }, { value: "single", label: t("Single image") }]} />
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_330px] short:grid-cols-[minmax(0,1fr)_260px] short:gap-3">
        <Panel flush className="overflow-hidden">
          <div ref={wrap} role="region" aria-label="Satellite imagery viewer" className="relative h-[clamp(340px,52dvh,600px)] select-none overflow-hidden bg-[#0a1222] lg:h-full lg:min-h-[640px] short:h-[calc(100dvh-96px)] short:min-h-[220px]">
            <div ref={rb} aria-label="Primary satellite image" className="!absolute inset-0" />
            {mode === "compare" && (
              <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
                <div ref={ra} aria-label="Earlier comparison satellite image" className="!absolute inset-0" />
              </div>
            )}
            {!hasWebGL && <p className="absolute inset-0 grid place-items-center p-6 text-center text-white">WebGL is turned off in this browser, so satellite imagery tiles cannot be drawn.</p>}
            {mode === "compare" && (
              <>
                <button
                  type="button"
                  role="slider"
                  aria-label="Divider between earlier and later satellite images"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(split)}
                  aria-valuetext={`${Math.round(split)}% earlier image (${day(a.date)}), ${Math.round(100 - split)}% later image (${day(b.date)})`}
                  style={{ left: `${split}%` }}
                  className="absolute inset-y-0 z-10 w-11 -translate-x-1/2 cursor-ew-resize touch-none after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:bg-white"
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e); }}
                  onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && drag(e)}
                  onKeyDown={(e) => { if (e.key === "ArrowLeft") setSplit((s) => Math.max(2, s - 3)); if (e.key === "ArrowRight") setSplit((s) => Math.min(98, s + 3)); }}
                >
                  <span className="absolute left-1/2 top-1/2 z-10 grid size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-lg bg-white text-[#090e1a] shadow-lg">
                    <MoveHorizontal className="size-5" />
                  </span>
                </button>
                <span className="code absolute bottom-3 left-3 rounded-md border bg-raised/95 px-2.5 py-1 text-xs backdrop-blur-sm"><span className="mr-1.5 font-sans font-semibold text-subtle">Before</span>{day(a.date)}</span>
              </>
            )}
            <span className="code absolute bottom-3 right-3 rounded-md border bg-raised/95 px-2.5 py-1 text-xs backdrop-blur-sm">
              {mode === "compare" && <span className="mr-1.5 font-sans font-semibold text-subtle">After</span>}
              {day(b.date)}
            </span>
            <div className="absolute left-3 top-3 z-20"><GoTo onGo={go} onRegion={(c) => { const f = world?.features.find((x) => x.properties.iso3 === c); if (f) right.map.current?.fitBounds(bbox(f) as [number, number, number, number], { padding: 30, maxZoom: 7, animate: !reduceMotion }); }} /></div>
            {(sb === "error" || (mode === "compare" && sa === "error")) && <p role="status" className="absolute left-1/2 top-16 z-20 w-max max-w-[90%] -translate-x-1/2 rounded-md border bg-raised px-3 py-2 text-sm shadow-md">Some tiles did not load. The date may have no image, or the internet connection is blocked.</p>}
          </div>
        </Panel>
        <div className="grid content-start gap-4">
          <Panel><div className="grid gap-5">{mode === "compare" && controls("Left image (before)", a, setA, "date-a")}{controls(mode === "compare" ? "Right image (after)" : "Image", b, setB, "date-b")}<CheckRow checked={borders} onChange={setBorders}>Country borders</CheckRow></div></Panel>
          <Panel title={t("Jump to strong fire clusters")} note={t("From the latest detections")}><ul className="text-sm">{(clusters?.items ?? []).slice(0, 5).map((c) => <li key={c.id} className="border-b last:border-0"><button type="button" onClick={() => go(c.latitude, c.longitude, 7.5)} className="flex w-full justify-between gap-3 py-2 pointer-coarse:py-3 text-left hover:underline"><span className="font-medium">{c.country ?? t("Offshore")}</span><span className="code text-subtle">{position(c.latitude, c.longitude, 1)}</span></button></li>)}</ul></Panel>
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">{mode === "compare" && <Panel title={t("Left image metadata")}>{meta(a, sa)}</Panel>}<Panel title={mode === "compare" ? t("Right image metadata") : t("Image metadata")}>{meta(b, sb)}</Panel></div>
      <p className="mt-3 text-sm text-subtle">Imagery: NASA Global Imagery Browse Services (GIBS), part of NASA ESDIS. Your browser loads the tiles directly from NASA.</p>
    </>
  );
}
