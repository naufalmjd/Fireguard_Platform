import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, type Group, LineBasicMaterial, type Mesh, Points, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector3, type Texture } from "three";
import type { Cell, Cluster, Point } from "@/types";
import { subsolar, toVector } from "./math";

export type Light = "live" | "day" | "night";
const noise = (i: number) => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };

const vertex = /* glsl */ `
  varying vec2 vUv; varying vec3 vN; varying vec3 vP;
  void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
const earthFragment = /* glsl */ `
  uniform sampler2D uDay, uNight, uSurface, uNormal; uniform vec3 uSun; uniform float uAtmosphere, uClouds, uDrift;
  varying vec2 vUv; varying vec3 vN; varying vec3 vP;
  void main() {
    vec3 n = normalize(vN), east = normalize(cross(vec3(0.0, 1.0, 0.0), n)), north = cross(n, east);
    vec3 t = texture2D(uNormal, vUv).xyz * 2.0 - 1.0;
    vec3 bump = normalize(east * t.x * 0.8 + north * t.y * 0.8 + n * t.z);
    vec3 view = normalize(cameraPosition - vP);
    float flat_ = dot(n, uSun), day = smoothstep(-0.12, 0.22, flat_);
    vec3 surface = texture2D(uSurface, vUv).rgb;
    float shade = uClouds * smoothstep(0.25, 0.9, texture2D(uSurface, vUv - vec2(uDrift, 0.0)).b) * 0.35;
    vec3 base = texture2D(uDay, vUv).rgb;
    float g_ = dot(base, vec3(0.3, 0.59, 0.11));
    base = mix(vec3(g_), base, 0.86) * mix(vec3(1.0), vec3(0.62, 0.78, 0.98), 1.0 - smoothstep(0.28, 0.62, texture2D(uSurface, vUv).g));
    vec3 color = base * (0.07 + 1.25 * max(dot(bump, uSun), 0.0) * (1.0 - shade));
    float water = 1.0 - smoothstep(0.28, 0.62, surface.g);
    color += vec3(1.0, 0.92, 0.78) * water * pow(max(dot(reflect(-uSun, n), view), 0.0), 170.0) * 0.22 * day;
    vec3 lights = texture2D(uNight, vUv).rgb;
    color = mix(lights * vec3(1.5, 1.28, 0.95) + base * 0.018, color, day);
    float dusk = smoothstep(-0.12, 0.04, flat_) * (1.0 - smoothstep(0.02, 0.16, flat_));
    color += vec3(0.55, 0.22, 0.08) * dusk * 0.12 * uAtmosphere;
    float rim = pow(1.0 - max(dot(n, view), 0.0), 3.2);
    color += vec3(0.32, 0.6, 1.0) * rim * (0.12 + 0.75 * day) * uAtmosphere;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }`;
const cloudFragment = /* glsl */ `
  uniform sampler2D uSurface; uniform vec3 uSun; varying vec2 vUv; varying vec3 vN;
  void main() {
    float c = smoothstep(0.22, 0.95, texture2D(uSurface, vUv).b), l = dot(normalize(vN), uSun);
    gl_FragColor = vec4(vec3(0.05) + vec3(1.0, 0.98, 0.95) * smoothstep(-0.1, 0.5, l), c * (0.12 + 0.75 * smoothstep(-0.2, 0.2, l)));
    #include <colorspace_fragment>
  }`;
const airFragment = /* glsl */ `
  uniform vec3 uSun; varying vec3 vN; varying vec3 vP;
  void main() {
    vec3 view = normalize(cameraPosition - vP), n = normalize(vN);
    float edge = pow(clamp(dot(view, -n) * 2.1, 0.0, 1.0), 3.4), l = smoothstep(-0.45, 0.5, dot(n, uSun));
    vec3 c = mix(vec3(0.75, 0.42, 0.3), vec3(0.3, 0.58, 1.0), smoothstep(-0.3, 0.05, dot(n, uSun)));
    gl_FragColor = vec4(c, edge * l * 0.85);
    #include <colorspace_fragment>
  }`;

export function Earth({ high, clouds, atmosphere, light, onPointer }: { high: boolean; clouds: boolean; atmosphere: boolean; light: Light; onPointer: (p: Vector3) => void }) {
  // Always load fast 2k base textures first so the 3D scene mounts rapidly, then upgrade progressively to 4k in the background
  const [day2k, night2k, surface2k, normal] = useLoader(TextureLoader, ["/textures/day_2k.jpg", "/textures/night_2k.jpg", "/textures/surface_2k.jpg", "/textures/normal_2k.jpg"]) as Texture[];
  const { gl, camera } = useThree(), cloud = useRef<Mesh>(null), drift = useRef(0), sun = useMemo(() => new Vector3(1, 0, 0), []), down = useRef<[number, number] | null>(null);
  const mats = useMemo(() => {
    day2k.colorSpace = night2k.colorSpace = SRGBColorSpace;
    [day2k, night2k, surface2k, normal].forEach((t) => { t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); t.needsUpdate = true; });
    return {
      earth: new ShaderMaterial({ vertexShader: vertex, fragmentShader: earthFragment, uniforms: { uDay: { value: day2k }, uNight: { value: night2k }, uSurface: { value: surface2k }, uNormal: { value: normal }, uSun: { value: sun }, uAtmosphere: { value: 1 }, uClouds: { value: 1 }, uDrift: { value: 0 } } }),
      cloud: new ShaderMaterial({ vertexShader: vertex, fragmentShader: cloudFragment, transparent: true, depthWrite: false, uniforms: { uSurface: { value: surface2k }, uSun: { value: sun } } }),
      air: new ShaderMaterial({ vertexShader: vertex, fragmentShader: airFragment, transparent: true, depthWrite: false, side: BackSide, blending: AdditiveBlending, uniforms: { uSun: { value: sun } } }),
    };
  }, [day2k, night2k, surface2k, normal, gl, sun]);

  useEffect(() => {
    if (!high) {
      mats.earth.uniforms.uDay.value = day2k;
      mats.earth.uniforms.uNight.value = night2k;
      mats.earth.uniforms.uSurface.value = surface2k;
      mats.cloud.uniforms.uSurface.value = surface2k;
      return;
    }
    let cancelled = false;
    const loader = new TextureLoader();
    const loaded: Texture[] = [];
    const maxAniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    Promise.all([
      loader.loadAsync("/textures/day_4k.jpg"),
      loader.loadAsync("/textures/night_4k.jpg"),
      loader.loadAsync("/textures/surface_4k.jpg"),
    ]).then(([d4, n4, s4]) => {
      if (cancelled) { [d4, n4, s4].forEach((t) => t.dispose()); return; }
      d4.colorSpace = n4.colorSpace = SRGBColorSpace;
      [d4, n4, s4].forEach((t) => { t.anisotropy = maxAniso; t.needsUpdate = true; loaded.push(t); });
      mats.earth.uniforms.uDay.value = d4;
      mats.earth.uniforms.uNight.value = n4;
      mats.earth.uniforms.uSurface.value = s4;
      mats.cloud.uniforms.uSurface.value = s4;
    }).catch(() => {
      // Keep 2k fallback seamlessly on slow/offline networks
    });
    return () => {
      cancelled = true;
      mats.earth.uniforms.uDay.value = day2k;
      mats.earth.uniforms.uNight.value = night2k;
      mats.earth.uniforms.uSurface.value = surface2k;
      mats.cloud.uniforms.uSurface.value = surface2k;
      loaded.forEach((t) => t.dispose());
    };
  }, [high, mats, day2k, night2k, surface2k, gl]);

  useEffect(() => { mats.earth.uniforms.uAtmosphere.value = atmosphere ? 1 : 0; mats.earth.uniforms.uClouds.value = clouds ? 1 : 0; }, [mats, atmosphere, clouds]);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  useFrame((_, dt) => {
    if (light === "live") { const s = subsolar(); toVector(s.latitude, s.longitude, 1, sun); }
    else { sun.copy(camera.position).normalize(); if (light === "night") sun.negate(); else sun.applyAxisAngle(new Vector3(0, 1, 0), -0.5).setY(sun.y + 0.25).normalize(); }
    drift.current = (drift.current + dt * 0.00035) % 1;
    mats.earth.uniforms.uDrift.value = drift.current;
    if (cloud.current) cloud.current.rotation.y = drift.current * Math.PI * 2;
  });
  const seg = high ? 128 : 64;
  return (
    <>
      <mesh material={mats.earth} onPointerDown={(e) => { down.current = [e.clientX, e.clientY]; }} onPointerUp={(e) => { const d = down.current; if (d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) < 6) onPointer(e.point.clone()); }}><sphereGeometry args={[1, seg, seg]} /></mesh>
      {clouds && <mesh ref={cloud} material={mats.cloud} raycast={() => null} renderOrder={3}><sphereGeometry args={[1.012, seg, seg]} /></mesh>}
      {atmosphere && <mesh material={mats.air} raycast={() => null}><sphereGeometry args={[1.13, 64, 64]} /></mesh>}
    </>
  );
}

const pointVertex = /* glsl */ `
  attribute vec3 aColor; attribute float aSize; uniform float uScale; varying vec3 vC;
  void main() { vC = aColor; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = clamp(aSize * uScale / -p.z, 1.6, 26.0); }`;
const pointFragment = /* glsl */ `
  varying vec3 vC;
  void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vC, smoothstep(0.5, 0.12, d) * 0.9);
    #include <colorspace_fragment>
  }`;
export function Hotspots({ rows }: { rows: Point[] }) {
  const size = useThree((s) => s.size), dpr = useThree((s) => s.viewport.dpr);
  const points = useMemo(() => {
    const n = rows.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n), v = new Vector3(), a = new Color("#f09436"), b = new Color("#ffeed8"), c = new Color();
    rows.forEach((r, i) => { toVector(r[2], r[1], 1.004, v).toArray(pos, i * 3); const t = Math.min(1, Math.log10(1 + (r[3] ?? 0)) / 2.4); c.copy(a).lerp(b, t).toArray(col, i * 3); sz[i] = 0.0034 + 0.01 * t; });
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3)); g.setAttribute("aColor", new BufferAttribute(col, 3)); g.setAttribute("aSize", new BufferAttribute(sz, 1));
    const p = new Points(g, new ShaderMaterial({ vertexShader: pointVertex, fragmentShader: pointFragment, transparent: true, depthWrite: false, uniforms: { uScale: { value: 1000 } } }));
    p.raycast = () => {}; p.renderOrder = 4;
    return p;
  }, [rows]);
  useEffect(() => { (points.material as ShaderMaterial).uniforms.uScale.value = size.height * dpr; }, [points, size, dpr]);
  useEffect(() => () => { points.geometry.dispose(); (points.material as ShaderMaterial).dispose(); }, [points]);
  return <primitive object={points} />;
}

const flameVertex = /* glsl */ `
  attribute vec3 aDrift; attribute float aSeed; attribute float aPower; uniform float uTime, uScale; varying float vL;
  void main() { vL = fract(uTime * (0.16 + 0.16 * aSeed) + aSeed * 7.0); vec3 p = position * (1.004 + vL * 0.075 * aPower) + aDrift * vL; vec4 q = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = max(1.0, uScale * 0.017 * aPower * (1.0 - 0.65 * vL) / -q.z); }`;
const flameFragment = /* glsl */ `
  varying float vL;
  void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; vec3 c = mix(vec3(1.0, 0.86, 0.68), vec3(0.94, 0.52, 0.18), vL); gl_FragColor = vec4(c, smoothstep(0.5, 0.0, d) * (1.0 - vL) * 0.75); }`;
/** Rising sparks above the strongest clusters. Height follows radiative power. */
export function Activity({ clusters, still }: { clusters: Cluster[]; still: boolean }) {
  const size = useThree((s) => s.size), dpr = useThree((s) => s.viewport.dpr);
  const obj = useMemo(() => {
    const top = clusters.slice(0, 70), k = 16, n = top.length * k, pos = new Float32Array(n * 3), dr = new Float32Array(n * 3), seed = new Float32Array(n), pw = new Float32Array(n), v = new Vector3(), max = Math.log10(1 + (top[0]?.frp_total ?? 1));
    top.forEach((c, i) => { for (let j = 0; j < k; j++) { const q = i * k + j; toVector(c.latitude + (noise(q) - 0.5) * 0.9, c.longitude + (noise(q + 0.5) - 0.5) * 0.9, 1, v).toArray(pos, q * 3); for (let a = 0; a < 3; a++) dr[q * 3 + a] = (noise(q * 3.7 + a) - 0.5) * 0.02; seed[q] = noise(q * 1.3); pw[q] = 0.45 + 0.75 * (Math.log10(1 + c.frp_total) / max) ** 3; } });
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3)); g.setAttribute("aDrift", new BufferAttribute(dr, 3)); g.setAttribute("aSeed", new BufferAttribute(seed, 1)); g.setAttribute("aPower", new BufferAttribute(pw, 1));
    const p = new Points(g, new ShaderMaterial({ vertexShader: flameVertex, fragmentShader: flameFragment, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: { value: 3 }, uScale: { value: 1000 } } }));
    p.raycast = () => {}; p.frustumCulled = false; p.renderOrder = 5;
    return p;
  }, [clusters]);
  useEffect(() => () => { obj.geometry.dispose(); (obj.material as ShaderMaterial).dispose(); }, [obj]);
  useFrame((_, dt) => { const u = (obj.material as ShaderMaterial).uniforms; u.uScale.value = size.height * dpr; if (!still) u.uTime.value += dt; });
  return <primitive object={obj} />;
}

/** Predicted risk painted around each sample cell. */
export function RiskSkin({ cells }: { cells: Cell[] }) {
  const map = useMemo(() => {
    const c = document.createElement("canvas"); c.width = 2048; c.height = 1024;
    const x = c.getContext("2d")!, tone = ["59,158,118", "232,198,82", "240,100,68", "224,102,184"];
    [...cells].sort((a, b) => (a.risk_level ?? 0) - (b.risk_level ?? 0)).forEach((d) => {
      const l = d.risk_level ?? 0, u = ((d.longitude + 180) / 360) * 2048, v = ((90 - d.latitude) / 180) * 1024, r = 10 + 9 * l, sx = 1 / Math.max(0.25, Math.cos((d.latitude * Math.PI) / 180)), g = x.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `rgba(${tone[l]},.95)`); g.addColorStop(0.45, `rgba(${tone[l]},.6)`); g.addColorStop(1, `rgba(${tone[l]},0)`);
      x.setTransform(sx, 0, 0, 1, u, v); x.fillStyle = g; x.fillRect(-r, -r, 2 * r, 2 * r);
    });
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
    return t;
  }, [cells]);
  useEffect(() => () => map.dispose(), [map]);
  return <mesh raycast={() => null} renderOrder={2}><sphereGeometry args={[1.0025, 96, 96]} /><meshBasicMaterial map={map} transparent depthWrite={false} toneMapped={false} /></mesh>;
}

type World = GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, { iso3: string }>;
export function Borders({ world, only, color, opacity, r = 1.0032 }: { world: World; only?: string; color: string; opacity: number; r?: number }) {
  const geo = useMemo(() => {
    const p: number[] = [], a = new Vector3(), b = new Vector3();
    for (const f of world.features) { if (only && f.properties.iso3 !== only) continue; for (const poly of f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) for (const ring of poly) for (let i = 1; i < ring.length; i++) { toVector(ring[i - 1][1], ring[i - 1][0], r, a); toVector(ring[i][1], ring[i][0], r, b); p.push(a.x, a.y, a.z, b.x, b.y, b.z); } }
    return new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(p), 3));
  }, [world, only, r]);
  const mat = useMemo(() => new LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }), [color, opacity]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <lineSegments geometry={geo} material={mat} raycast={() => null} renderOrder={3} />;
}

export const ORBITS = [{ name: "NOAA-20", altitude: 824, inclination: 98.7, phase: 0, color: "#3cc7c9" }, { name: "NOAA-21", altitude: 824, inclination: 98.7, phase: Math.PI, color: "#cbd5e1" }];
/** Schematic sun-synchronous orbits. Shape, height and local time are real, the position along the orbit is not. */
export function Orbits({ still }: { still: boolean }) {
  const group = useRef<Group>(null), dots = useRef<(Mesh | null)[]>([]), t = useRef(0);
  const at = (o: (typeof ORBITS)[number], a: number, out = new Vector3()) => { const i = (o.inclination * Math.PI) / 180, r = 1 + o.altitude / 6371; return out.set(r * Math.cos(a), r * Math.sin(a) * Math.sin(i), -r * Math.sin(a) * Math.cos(i)); };
  const line = useMemo(() => new BufferGeometry().setFromPoints(Array.from({ length: 257 }, (_, i) => at(ORBITS[0], (i / 256) * Math.PI * 2))), []);
  useFrame((_, dt) => {
    if (!still) t.current += dt * 0.12;
    if (group.current) group.current.rotation.y = ((subsolar().longitude + 22.5) * Math.PI) / 180;
    ORBITS.forEach((o, i) => { const m = dots.current[i]; if (m) at(o, t.current + o.phase, m.position); });
  });
  return (
    <group ref={group}>
      <lineLoop geometry={line} raycast={() => null}><lineBasicMaterial color="#3cc7c9" transparent opacity={0.55} /></lineLoop>
      {ORBITS.map((o, i) => <mesh key={o.name} ref={(m) => { dots.current[i] = m; }} raycast={() => null}><sphereGeometry args={[0.011, 16, 16]} /><meshBasicMaterial color={o.color} /></mesh>)}
    </group>
  );
}
