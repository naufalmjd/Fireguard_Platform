import { Html, OrbitControls, PerformanceMonitor, Stars } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { booleanPointInPolygon, centerOfMass, point } from "@turf/turf";
import { Box, LoaderCircle, SlidersHorizontal, X } from "lucide-react";
import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Vector3 } from "three";
import type { OrbitControls as Controls } from "three-stdlib";
import { Empty, PageHeader, Panel, RiskScale } from "@/components/common";
import { Activity, Borders, Earth, Hotspots, Orbits, RiskSkin, type Light } from "@/components/globe/earth";
import { toPosition, toVector } from "@/components/globe/math";
import { FireMap } from "@/components/map/fire-map";
import { HotspotCard } from "@/components/map/hotspot-card";
import { hasWebGL, reduceMotion } from "@/components/map/map-view";
import { Button } from "@/components/ui/button";
import { CheckRow, Segmented, Select } from "@/components/ui/controls";
import { Label } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/overlay";
import { useBoundaries, useCells, useClusters, usePoints, useRegions, useStats } from "@/hooks/queries";
import { month, number } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useMediaQuery } from "@/lib/utils";
import { useUi } from "@/store/ui";
import type { Point } from "@/types";

const REGIONS: Record<string, [number, number]> = { Africa: [4, 20], "South America": [-15, -60], "North America": [45, -100], "Southeast Asia": [3, 112], "Other Asia": [35, 95], Europe: [50, 15], Oceania: [-24, 135], Russia: [62, 95] };
type Target = { lat: number; lon: number; distance: number; key: number };

/** Moves the camera along the surface, never through the globe. */
function Rig({ target, controls, onIdle }: { target: Target | null; controls: React.RefObject<Controls | null>; onIdle: () => void }) {
  const { camera } = useThree(), goal = useRef<{ dir: Vector3; d: number } | null>(null);
  useEffect(() => { if (target) goal.current = { dir: toVector(target.lat, target.lon), d: target.distance }; }, [target]);
  useEffect(() => { const c = controls.current, stop = () => { goal.current = null; onIdle(); }; c?.addEventListener("start", stop); return () => c?.removeEventListener("start", stop); });
  useFrame((_, dt) => {
    const g = goal.current;
    if (!g) return;
    const k = reduceMotion ? 1 : 1 - Math.exp(-3.4 * Math.min(dt, 0.05)), dir = camera.position.clone().normalize(), d = camera.position.length();
    dir.lerp(g.dir, k).normalize(); camera.position.copy(dir.multiplyScalar(d + (g.d - d) * k)); controls.current?.update();
    if (camera.position.clone().normalize().distanceTo(g.dir) < 0.002 && Math.abs(camera.position.length() - g.d) < 0.004) goal.current = null;
  });
  return null;
}
function Tag({ lat, lon, children }: { lat: number; lon: number; children: ReactNode }) {
  const p = useMemo(() => toVector(lat, lon, 1.02), [lat, lon]), el = useRef<HTMLDivElement>(null), { camera } = useThree();
  useFrame(() => { if (el.current) el.current.style.opacity = String(Math.max(0, Math.min(1, (p.clone().normalize().dot(camera.position.clone().normalize()) - 0.38) * 5))); });
  return <Html position={p} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}><div ref={el} className="whitespace-nowrap text-sm font-semibold text-white [text-shadow:0_1px_4px_#000,0_0_2px_#000]">{children}</div></Html>;
}
function Mounted({ onMount }: { onMount: () => void }) { useEffect(onMount, []); return null; } // eslint-disable-line
class Guard extends Component<{ children: ReactNode; fallback: ReactNode }, { bad: boolean }> { state = { bad: false }; static getDerivedStateFromError() { return { bad: true }; } render() { return this.state.bad ? this.props.fallback : this.props.children; } }

export default function Globe() {
  const { t } = useT();
  const small = useMediaQuery("(max-width: 767px)"), weak = small || (navigator.hardwareConcurrency ?? 8) <= 4;
  const [on, setOn] = useState({ hotspots: true, activity: true, risk: false, clouds: true, atmosphere: true, borders: true, labels: true, orbits: false }), [light, setLight] = useState<Light>("live"), [quality, setQuality] = useState<"auto" | "high" | "low">("auto"), [dpr, setDpr] = useState(weak ? 1.25 : 1.75), [lost, setLost] = useState(false), [loaded, setLoaded] = useState(false);
  const [target, setTarget] = useState<Target | null>(null), [spin, setSpin] = useState(!reduceMotion), [country, setCountry] = useState<string | null>(null), [hotspot, setHotspot] = useState<number | null>(null), controls = useRef<Controls>(null), focus = useUi((s) => s.focus);
  const pts = usePoints(), clusters = useClusters(), cells = useCells(), world = useBoundaries().data, regions = useRegions().data, selected = useMemo(() => pts.data?.rows.find((r) => r[0] === hotspot), [pts.data, hotspot]);
  const cid = regions?.countries.find((c) => c.iso3 === country)?.id ?? null, stats = useStats({ country_id: cid }), info = world?.features.find((f) => f.properties.iso3 === country);

  // Spatial latitude-band index (-90..90) so clicking the globe inspects ~1% of detections instead of all 130,000 rows
  const latBands = useMemo(() => {
    const bands: Point[][] = Array.from({ length: 181 }, () => []);
    for (const r of pts.data?.rows ?? []) {
      const idx = Math.max(0, Math.min(180, Math.floor(r[2]) + 90));
      bands[idx].push(r);
    }
    return bands;
  }, [pts.data]);

  const go = (lat: number, lon: number, distance = 2) => { setSpin(false); setTarget({ lat, lon, distance, key: Date.now() }); };
  const pickCountry = (iso: string | null) => { setCountry(iso); setHotspot(null); const f = world?.features.find((x) => x.properties.iso3 === iso); if (f) { const c = centerOfMass(f).geometry.coordinates; go(c[1], c[0], 1.95); } };
  useEffect(() => { if (focus) { go(focus.latitude, focus.longitude, 1.6); if (focus.hotspot) setHotspot(focus.hotspot); } }, []); // eslint-disable-line
  useEffect(() => {
    if (hotspot == null && !country) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setHotspot(null); setCountry(null); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hotspot, country]);

  function pointer(v: Vector3) {
    const p = toPosition(v), reach = on.hotspots ? Math.max(0.25, 1.5 * ((controls.current?.object.position.length() ?? 3) - 1)) : 0, cos = Math.cos((p.latitude * Math.PI) / 180);
    let best = reach, id: number | null = null, at: [number, number] = [0, 0];
    if (reach > 0) {
      const lo = Math.max(0, Math.floor(p.latitude - reach) + 90), hi = Math.min(180, Math.ceil(p.latitude + reach) + 90);
      for (let b = lo; b <= hi; b++) {
        for (const r of latBands[b]) {
          const y = r[2] - p.latitude;
          if (Math.abs(y) > best) continue;
          let x = Math.abs(r[1] - p.longitude);
          if (x > 180) x = 360 - x;
          const d = Math.hypot(x * cos, y);
          if (d < best) { best = d; id = r[0]; at = [r[2], r[1]]; }
        }
      }
    }
    setSpin(false);
    if (id != null) { setHotspot(id); go(at[0], at[1], Math.min(controls.current?.object.position.length() ?? 2, 1.9)); return; }
    setHotspot(null);
    setCountry(world?.features.find((f) => booleanPointInPolygon(point([p.longitude, p.latitude]), f))?.properties.iso3 ?? null);
  }
  const high = quality === "high" || (quality === "auto" && !weak);
  const layers = (
    <div className="grid gap-4">
      <div><Label>{t("Region")}</Label><Select label={t("Choose a region")} value={null} onChange={(v) => { if (v) { setCountry(null); setHotspot(null); go(...REGIONS[v], 2.2); } }} options={Object.keys(REGIONS).map((r) => ({ value: r, label: r }))} /></div>
      <div><Label>{t("Country")}</Label><Select label={t("Choose a country")} all={t("All countries")} value={country} onChange={pickCountry} options={(regions?.countries ?? []).map((c) => ({ value: c.iso3, label: c.name }))} /></div>
      <div><Label>{t("Light")}</Label><Segmented label={t("Light")} className="w-full" value={light} onChange={setLight} options={[{ value: "live", label: t("Sun now") }, { value: "day", label: t("Day") }, { value: "night", label: t("Night") }]} /></div>
      <fieldset><legend className="text-sm font-medium">{t("Show")}</legend>{([["hotspots", "Fire detections"], ["activity", "Fire activity particles"], ["risk", "Predicted risk"], ["clouds", "Clouds"], ["atmosphere", "Atmosphere"], ["borders", "Country borders"], ["labels", "Region names"], ["orbits", "Satellite orbits"]] as const).map(([k, l]) => <CheckRow key={k} checked={on[k]} onChange={(v) => setOn((s) => ({ ...s, [k]: v }))}>{t(l)}</CheckRow>)}</fieldset>
      <div><Label>{t("Detail")}</Label><Segmented label={t("Detail")} className="w-full" value={quality} onChange={setQuality} options={[{ value: "auto", label: t("Auto") }, { value: "high", label: t("High") }, { value: "low", label: t("Low") }]} /></div>
    </div>
  );
  const flat = <Panel flush className="overflow-hidden"><p className="border-b px-5 py-3 text-sm">This device cannot draw the 3D globe, so the flat map is shown instead.</p><FireMap className="h-[70vh]" initial={{ cells: true }} /></Panel>;
  if (!hasWebGL || lost) return <><PageHeader title={t("3D Earth")} description="Fire detections on the globe." />{flat}</>;
  return (
    <>
      <PageHeader title={t("3D Earth")} description={t("Turn the globe, zoom in, and select a detection or a country. All markers come from the same live detections as the flat map.")} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,1fr)_310px]">
        <div className="relative h-[calc(100dvh-280px)] min-h-[360px] overflow-hidden rounded-xl bg-[radial-gradient(circle_at_50%_45%,#18243c,#090e1a_74%)] ring-1 ring-inset ring-black/15 dark:ring-white/10 md:h-[68dvh] lg:h-[calc(100dvh-190px)] short:h-[calc(100dvh-96px)] short:min-h-[220px]">
          <Guard fallback={flat}>
            <Canvas camera={{ position: toVector(8, 105, small ? 3.7 : 2.9).toArray(), fov: 45, near: 0.01, far: 100 }} dpr={dpr} gl={{ antialias: !weak, powerPreference: "high-performance" }} aria-label="Interactive globe with fire detections" onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); setLost(true); })}>
              <PerformanceMonitor onDecline={() => quality === "auto" && setDpr((d) => Math.max(0.75, d - 0.25))} />
              <Suspense fallback={null}>
                <Mounted onMount={() => setLoaded(true)} />
                <Earth high={high} clouds={on.clouds} atmosphere={on.atmosphere} light={light} onPointer={pointer} />
                {on.risk && cells.data && <RiskSkin cells={cells.data.items} />}
                {on.borders && world && <Borders world={world} color="#cbd5e1" opacity={0.32} />}
                {country && world && <Borders world={world} only={country} color="#3cc7c9" opacity={1} r={1.0045} />}
                {on.hotspots && pts.data && <Hotspots rows={pts.data.rows} />}
                {on.activity && clusters.data && <Activity clusters={clusters.data.items} still={reduceMotion} />}
                {on.orbits && <Orbits still={reduceMotion} />}
                {on.labels && !country && Object.entries(REGIONS).map(([n, [la, lo]]) => <Tag key={n} lat={la} lon={lo}>{n}</Tag>)}
                {country && info && <Tag lat={centerOfMass(info).geometry.coordinates[1]} lon={centerOfMass(info).geometry.coordinates[0]}>{info.properties.name}</Tag>}
                {selected && <Html position={toVector(selected[2], selected[1], 1.006)} center zIndexRange={[4, 0]} style={{ pointerEvents: "none" }}><span className="block size-6 rounded-md border-2 border-white" /></Html>}
              </Suspense>
              <Stars radius={30} depth={20} count={weak ? 900 : 2200} factor={1.6} saturation={0} fade speed={0} />
              <OrbitControls ref={controls as never} enablePan={false} minDistance={1.18} maxDistance={6} enableDamping dampingFactor={0.08} rotateSpeed={0.45} zoomSpeed={0.7} autoRotate={spin} autoRotateSpeed={0.35} />
              <Rig target={target} controls={controls} onIdle={() => setSpin(false)} />
            </Canvas>
          </Guard>
          {!(hotspot != null || info) && (
            <div className="absolute bottom-3 right-3 z-10 lg:hidden">
              <Dialog>
                <DialogTrigger asChild><Button variant="outline" className="bg-raised"><SlidersHorizontal />{t("Layers & places")}</Button></DialogTrigger>
                <DialogContent title={t("Layers and places")} side={small ? "bottom" : "right"}>{layers}</DialogContent>
              </Dialog>
            </div>
          )}
          {!loaded && (
            <div role="status" className="absolute inset-0 grid place-items-center bg-[#090e1a]/60 text-sm text-white backdrop-blur-[2px]">
              <span className="inline-flex items-center gap-2.5"><LoaderCircle className="size-4 animate-spin text-[#3cc7c9]" />Loading globe textures...</span>
            </div>
          )}
          {(hotspot != null || info) && (
            <div className="absolute bottom-3 left-3 right-3 z-10 max-h-[62%] float overflow-y-auto rounded-xl border bg-raised sm:right-auto">
              {hotspot != null ? (
                <HotspotCard id={hotspot} onClose={() => setHotspot(null)} className="w-full sm:w-[310px]" />
              ) : (
                <div className="w-full p-4 sm:w-[310px]">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold">{info!.properties.name}</p>
                    <button type="button" onClick={() => setCountry(null)} aria-label="Close country details" className="-mr-1.5 -mt-1.5 reach grid size-9 place-items-center rounded-md text-subtle hover:bg-muted hover:text-foreground"><X className="size-4" /></button>
                  </div>
                  <p className="num mt-1 text-sm">{stats.data && !stats.isPlaceholderData ? `${number(stats.data.total)} detections in the last stored days, ${number(stats.data.frp_total ?? 0)} MW in total.` : "Loading detections..."}</p>
                  {cid && <Link to={`/monitoring?country=${cid}`} className="mt-2.5 inline-block text-sm font-medium text-info-text underline underline-offset-4">Open in Global Fire Monitoring</Link>}
                </div>
              )}
            </div>
          )}
          {(on.risk || on.orbits) && <div className="pointer-events-none absolute left-3 top-3 z-10 max-w-[calc(100%-24px)] float rounded-lg border bg-raised px-3 py-2 text-xs sm:text-sm">{on.risk && <RiskScale />}{on.orbits && <p className={on.risk ? "mt-1" : ""}>Orbits of NOAA-20 and NOAA-21 are schematic and do not represent live telemetry.</p>}</div>}
        </div>
        <Panel title={t("Layers and places")} note={cells.data ? `${t("Predicted risk")} — ${month(cells.data.forecast_period)}` : undefined} className="self-start max-lg:hidden">{layers}</Panel>
      </div>
      <p className="mt-3 flex items-center gap-2 text-sm text-subtle"><Box className="size-4 shrink-0" />Earth textures: Solar System Scope, CC BY 4.0, resized. The cloud layer is an illustration, not current weather.</p>
      {pts.isError && <Empty title="Detections could not be loaded">{pts.error.message}</Empty>}
    </>
  );
}
