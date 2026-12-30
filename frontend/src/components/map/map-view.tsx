import type { Layer, PickingInfo } from "@deck.gl/core";
import { MapLibreOverlay } from "@deck.gl/maplibre";
import * as maplibregl from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useBoundaries } from "@/hooks/queries";
import { cn } from "@/lib/utils";
import { useUi, type BaseMap } from "@/store/ui";

maplibregl.setWorkerUrl(workerUrl);
export const GIBS = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best";
const NASA = "Imagery: NASA GIBS, ESDIS";
const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const motionMql = matchMedia("(prefers-reduced-motion: reduce)");
export let reduceMotion = motionMql.matches;
motionMql.addEventListener("change", () => { reduceMotion = motionMql.matches; });
export const hasWebGL = (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } })();

const MAX = 85.0511287798066;
const relief = (dark: boolean) => `/textures/relief_${dark ? "dark" : "light"}_${innerWidth * devicePixelRatio > 1100 ? "4k" : "2k"}.jpg`;

function style(): maplibregl.StyleSpecification {
  const raster = (layer: string, ext: string): maplibregl.RasterSourceSpecification => ({ type: "raster", tileSize: 256, maxzoom: 8, attribution: NASA, tiles: [`${GIBS}/${layer}/default/2004-08-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.${ext}`] });
  return {
    version: 8,
    sources: {
      relief: { type: "image", url: relief(document.documentElement.classList.contains("dark")), coordinates: [[-180, MAX], [180, MAX], [180, -MAX], [-180, -MAX]] },
      countries: { type: "geojson", data: { type: "FeatureCollection", features: [] }, attribution: "Boundaries: Natural Earth" },
      satellite: raster("BlueMarble_NextGeneration", "jpeg"),
      terrain: raster("BlueMarble_ShadedRelief_Bathymetry", "jpeg"),
    },
    layers: [
      { id: "sea", type: "background", paint: { "background-color": css("--map-sea") } },
      { id: "land", type: "fill", source: "countries", paint: { "fill-color": css("--map-land") } },
      { id: "relief", type: "raster", source: "relief", paint: { "raster-opacity": ["interpolate", ["linear"], ["zoom"], 3.6, 1, 6, 0.25], "raster-fade-duration": 0 } },
      { id: "satellite", type: "raster", source: "satellite", layout: { visibility: "none" } },
      { id: "terrain", type: "raster", source: "terrain", layout: { visibility: "none" } },
      { id: "borders", type: "line", source: "countries", paint: { "line-color": css("--map-line"), "line-width": ["interpolate", ["linear"], ["zoom"], 1, 0.6, 6, 1.4] } },
      { id: "picked", type: "line", source: "countries", filter: ["==", ["get", "iso3"], ""], paint: { "line-color": css("--ring"), "line-width": 2.5 } },
    ],
  };
}

export interface MapProps {
  layers?: Layer[];
  onPick?: (info: PickingInfo) => boolean | void;
  onCountry?: (iso3: string | null) => void;
  country?: string | null;
  target?: { latitude: number; longitude: number; zoom?: number; key: number } | null;
  bounds?: { box: [number, number, number, number]; key: string } | null;
  popup?: { latitude: number; longitude: number; content: ReactNode; onClose: () => void } | null;
  tooltip?: (info: PickingInfo) => string | null;
  base?: BaseMap;
  borders?: boolean;
  className?: string;
  label: string;
  children?: ReactNode;
  onZoom?: (z: number) => void;
  onReady?: (m: maplibregl.Map) => void;
}

export function MapView({ layers, onPick, onCountry, country, target, bounds, popup, tooltip, base = "auto", borders = true, className, label, children, onZoom, onReady }: MapProps) {
  const box = useRef<HTMLDivElement>(null), map = useRef<maplibregl.Map | null>(null), overlay = useRef<MapLibreOverlay | null>(null), [ready, setReady] = useState(false), [tileError, setTileError] = useState(false);
  const dark = useUi((s) => s.dark), world = useBoundaries(), [holder] = useState(() => document.createElement("div"));
  const fn = useRef({ onPick, onCountry, tooltip, onZoom, onReady });
  fn.current = { onPick, onCountry, tooltip, onZoom, onReady };

  useEffect(() => {
    if (!hasWebGL) return;
    const m = new maplibregl.Map({ container: box.current!, style: style(), center: [30, 12], zoom: 1, minZoom: 0.4, maxZoom: 14, attributionControl: false, dragRotate: false, pitchWithRotate: false });
    m.touchZoomRotate.disableRotation();
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    m.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
    m.once("load", () => { box.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"); });
    const o = new MapLibreOverlay({
      interleaved: false,
      layers: [],
      pickingRadius: 6,
      getTooltip: (i: PickingInfo) => {
        const t = i.object && fn.current.tooltip?.(i);
        return t
          ? { text: t, style: { background: css("--raised"), color: css("--foreground"), border: `1px solid ${css("--border")}`, borderRadius: "8px", padding: "7px 11px", fontFamily: "Inter Variable, sans-serif", fontSize: "13.5px", lineHeight: "1.45", whiteSpace: "pre-line", boxShadow: css("--shadow-pop") } }
          : null;
      },
    });
    m.addControl(o);
    let handled = false;
    o.setProps({ onClick: (i: PickingInfo) => { handled = !!i.object && fn.current.onPick?.(i) !== false; } });
    m.on("click", (e) => { setTimeout(() => { if (!handled && fn.current.onCountry && m.getLayer("land")) fn.current.onCountry((m.queryRenderedFeatures(e.point, { layers: ["land"] })[0]?.properties.iso3 as string) ?? null); handled = false; }, 30); });
    m.on("zoom", () => fn.current.onZoom?.(m.getZoom()));
    m.on("error", (e) => { const s = (e as unknown as { sourceId?: string }).sourceId; if (s === "satellite" || s === "terrain") setTileError(true); });
    m.on("load", () => { setReady(true); fn.current.onReady?.(m); });
    map.current = m; overlay.current = o;
    if (import.meta.env.DEV || navigator.webdriver) (window as unknown as { __map: maplibregl.Map }).__map = m;
    return () => { m.remove(); map.current = null; };
  }, []);

  useEffect(() => { if (ready && world.data) (map.current!.getSource("countries") as maplibregl.GeoJSONSource).setData(world.data); }, [ready, world.data]);
  useEffect(() => { if (ready) overlay.current!.setProps({ layers: (layers ?? []).map((l) => l.clone({})) }); }, [ready, layers]);
  useEffect(() => {
    if (!ready) return;
    const m = map.current!, tint = base === "light" || base === "dark" ? base : null, raster = base === "satellite" || base === "terrain";
    const c = tint === "light" ? ["#d1d9e2", "#f6f4ee", "#919cad"] : tint === "dark" ? ["#0a1222", "#1a2842", "#465a7d"] : [css("--map-sea"), css("--map-land"), css("--map-line")];
    m.setPaintProperty("sea", "background-color", c[0]); m.setPaintProperty("land", "fill-color", c[1]);
    m.setPaintProperty("borders", "line-color", raster ? "rgba(255,255,255,.55)" : c[2]); m.setPaintProperty("picked", "line-color", css("--ring"));
    const tone = tint ? tint === "dark" : dark, src = m.getSource("relief") as maplibregl.ImageSource;
    if (src.url !== relief(tone)) src.updateImage({ url: relief(tone) });
    m.setLayoutProperty("relief", "visibility", raster ? "none" : "visible");
    for (const l of ["satellite", "terrain"]) m.setLayoutProperty(l, "visibility", base === l ? "visible" : "none");
    m.setLayoutProperty("borders", "visibility", borders ? "visible" : "none");
    setTileError(false);
  }, [ready, base, dark, borders]);
  useEffect(() => { if (ready) map.current!.setFilter("picked", ["==", ["get", "iso3"], country ?? ""]); }, [ready, country]);
  useEffect(() => { if (ready && target) map.current!.flyTo({ center: [target.longitude, target.latitude], zoom: target.zoom ?? Math.max(5, map.current!.getZoom()), animate: !reduceMotion, duration: 1300 }); }, [ready, target?.key]); // eslint-disable-line
  useEffect(() => { if (ready && bounds) map.current!.fitBounds(bounds.box, { padding: 40, maxZoom: 6, animate: !reduceMotion }); }, [ready, bounds?.key]); // eslint-disable-line

  const close = useRef(popup?.onClose);
  close.current = popup?.onClose;
  useEffect(() => {
    if (!popup) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close.current?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [!!popup]); // eslint-disable-line

  useEffect(() => {
    if (!ready || !popup) return;
    const p = new maplibregl.Popup({ closeButton: false, closeOnClick: false, maxWidth: "none", offset: 12, className: "fg-popup" }).setLngLat([popup.longitude, popup.latitude]).setDOMContent(holder).addTo(map.current!);
    const m = map.current!, inside = () => {
      const a = holder.getBoundingClientRect(), b = m.getContainer().getBoundingClientRect(), gap = 12;
      const dy = a.bottom > b.bottom - gap ? a.bottom - b.bottom + gap : a.top < b.top + gap ? a.top - b.top - gap : 0, dx = a.right > b.right - gap ? a.right - b.right + gap : a.left < b.left + gap ? a.left - b.left - gap : 0;
      if (a.height && (dx || dy)) m.panBy([dx, dy], { duration: reduceMotion ? 0 : 250 });
    };
    const later = () => { if (!m.isMoving()) inside(); else m.once("moveend", inside); }, t = setTimeout(later, 60), size = new ResizeObserver(later);
    size.observe(holder);
    return () => { clearTimeout(t); size.disconnect(); m.off("moveend", inside); p.remove(); };
  }, [ready, popup?.latitude, popup?.longitude, holder]); // eslint-disable-line

  return (
    <div role="region" aria-label={label} className={cn("relative isolate overflow-hidden bg-[var(--map-sea)]", className)}>
      <div ref={box} className="!absolute inset-0" />
      {!hasWebGL && <p className="absolute inset-0 grid place-items-center p-6 text-center text-subtle">This browser cannot draw interactive maps because WebGL is turned off. The data tables and summaries on this page remain available.</p>}
      {tileError && <p role="status" className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-md border bg-raised px-3 py-1.5 text-sm shadow-md">NASA imagery did not load. Check your internet connection.</p>}
      {children}
      {popup && createPortal(popup.content, holder)}
    </div>
  );
}
