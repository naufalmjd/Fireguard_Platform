import { useEffect, useRef, type PointerEvent } from "react";
import { cn } from "@/lib/utils";

/* Two tongues of flame, each with a lit side and a shaded side. Every list is a closed run of cubic Bezier points. */
const PARTS: { flame: number; fill: string; points: [number, number][] }[] = [
  { flame: 0, fill: "#134C67", points: [[7.26, -57.16], [6.92, -42.17], [-0.82, -30.38], [-11.28, -11.64], [-18.53, 1.35], [-27.09, 22.08], [-19.63, 38.44], [-16.87, 44.52], [-11.89, 48.32], [-5.74, 48.8], [-7.21, 47.04], [-8.53, 41.16], [-7.91, 33.55], [-7.05, 23.03], [8.14, 3.98], [12.94, -14.56], [16.24, -27.31], [14.06, -43.15], [7.26, -57.16]] },
  { flame: 0, fill: "#197697", points: [[7.26, -57.16], [6.92, -42.17], [-0.82, -30.38], [-11.28, -11.64], [-18.53, 1.35], [-27.09, 22.08], [-19.63, 38.44], [-16.87, 44.52], [-11.89, 48.32], [-5.74, 48.8], [-16.73, 40.34], [-16.81, 29.64], [-12.59, 18.05], [-8.64, 7.17], [-1.51, -3.8], [3.04, -14.69], [12.12, -36.48], [8.16, -57.77], [7.26, -57.16]] },
  { flame: 1, fill: "#BD4C00", points: [[17.46, -15.8], [17.09, -5.26], [11.86, 2.65], [4.66, 15.55], [-0.9, 25.51], [-6.35, 39.94], [-0.65, 50.87], [0.78, 53.62], [3.6, 56.65], [8.46, 57.2], [6.65, 54.19], [6.89, 49.5], [6.93, 47.31], [7.05, 40.14], [17.66, 26.97], [21.18, 14.11], [21.55, 12.75], [25.22, 0.8], [17.46, -15.8]] },
  { flame: 1, fill: "#FF6501", points: [[17.46, -15.8], [17.09, -5.26], [11.86, 2.65], [4.66, 15.55], [-0.9, 25.51], [-6.35, 39.94], [-0.65, 50.87], [0.78, 53.62], [3.6, 56.65], [8.46, 57.2], [3.05, 52.86], [1.19, 47.8], [2.29, 41.36], [3.81, 32.48], [10.79, 22.49], [14.56, 13.35], [20.12, -0.14], [18.63, -13.64], [17.46, -15.8]] },
];
const TOP = -57.2, BASE = 57.2;
const isReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Outline of one part. Lean bends the tips, flicker sends a wave upward. At rest it is the logo as drawn. */
function outline({ flame, points }: (typeof PARTS)[number], lean: number, flicker: number, time: number) {
  const p = points.map(([x, y]) => {
    const h = (BASE - y) / (BASE - TOP);
    return `${(x + 14 * lean * h ** 1.7 + 3.4 * flicker * h * Math.sin(4.6 * h - 6 * time + 1.1 * flame)).toFixed(2)} ${y}`;
  });
  let out = `M${p[0]}`;
  for (let i = 1; i < p.length; i += 3) out += `C${p[i]} ${p[i + 1]} ${p[i + 2]}`;
  return `${out}Z`;
}

/** Flickers once on arrival and while data loads, and bends toward the pointer. */
export function Logo({ short, busy, className }: { short?: boolean; busy?: boolean; className?: string }) {
  const root = useRef<HTMLSpanElement>(null), mark = useRef<SVGSVGElement>(null), shapes = useRef<(SVGPathElement | null)[]>([]);
  const s = useRef({ lean: 0, toLean: 0, flicker: 0, held: false, busy: false, until: 0, frame: 0, last: 0 });
  function draw(now: number) {
    const n = s.current, dt = Math.min(0.05, (now - (n.last || now)) / 1000), k = 1 - Math.exp(-dt * 5), lively = n.held || n.busy || now < n.until;
    n.last = now; n.lean += (n.toLean - n.lean) * k; n.flicker += ((lively ? 1 : 0) - n.flicker) * k * 0.7;
    const live = lively || n.flicker > 0.01 || Math.abs(n.toLean - n.lean) > 0.004;
    if (!live) { n.lean = n.toLean; n.flicker = 0; n.last = 0; }
    shapes.current.forEach((el, i) => el?.setAttribute("d", outline(PARTS[i], n.lean, n.flicker, now / 1000)));
    n.frame = live ? requestAnimationFrame(draw) : 0;
  }
  const wake = () => { if (!isReducedMotion() && !s.current.frame) s.current.frame = requestAnimationFrame(draw); };
  function move(e: PointerEvent) {
    const b = mark.current!.getBoundingClientRect();
    s.current.toLean = Math.max(-1, Math.min(1, (e.clientX - b.left - b.width / 2) / (b.width * 1.6))); s.current.held = true; wake();
  }
  const leave = () => { s.current.held = false; s.current.toLean = 0; wake(); };
  const light = () => { s.current.until = performance.now() + 1600; wake(); };
  useEffect(() => { const link = root.current?.closest("a"); light(); link?.addEventListener("focus", light); return () => { link?.removeEventListener("focus", light); cancelAnimationFrame(s.current.frame); s.current.frame = 0; }; }, []); // eslint-disable-line
  useEffect(() => { s.current.busy = !!busy; if (busy) wake(); }, [busy]); // eslint-disable-line
  return (
    <span ref={root} role="img" aria-label="FireGuard" className={cn("inline-flex h-10 items-center gap-[10px]", className)} onPointerMove={move} onPointerDown={move} onPointerLeave={leave} onPointerCancel={leave}>
      <svg ref={mark} viewBox="-23.5 -58.5 47 117" className="h-full shrink-0 overflow-visible" aria-hidden="true">
        {PARTS.map((part, i) => <path key={i} ref={(el) => { shapes.current[i] = el; }} d={outline(part, 0, 0, 0)} fill={part.fill} />)}
      </svg>
      {!short && <svg viewBox="6.0 -73.0 427.2 95.4" className="h-[56%] shrink-0 translate-y-[10%]" aria-hidden="true"><path fill="currentColor" d="M6.98 0V-70H59.16V-60.15H18.27V-39.63H45.24V-30.03H18.27V0ZM66.61 0V-51.16H77.33V0ZM71.97 -58.98Q69.33 -58.98 67.41 -60.9Q65.5 -62.81 65.5 -65.45Q65.5 -68.17 67.41 -70.05Q69.33 -71.93 71.97 -71.93Q74.69 -71.93 76.56 -70.05Q78.44 -68.17 78.44 -65.45Q78.44 -62.81 76.56 -60.9Q74.69 -58.98 71.97 -58.98ZM87.31 0V-51.16H98.03V-44.73Q100.44 -48.37 103.97 -50.33Q107.5 -52.29 111.99 -52.29Q115.23 -52.26 117.22 -51.37V-41.81Q115.81 -42.43 114.24 -42.7Q112.68 -42.98 111.08 -42.98Q106.78 -42.98 103.4 -40.67Q100.03 -38.36 98.03 -34.04V0ZM148.1 0.94Q140.56 0.94 134.45 -2.59Q128.34 -6.11 124.75 -12.13Q121.17 -18.14 121.17 -25.59Q121.17 -32.98 124.6 -38.96Q128.04 -44.94 133.9 -48.47Q139.76 -51.99 146.97 -51.99Q154.08 -51.99 159.68 -48.43Q165.27 -44.87 168.53 -38.77Q171.8 -32.68 171.8 -25.02V-22.08H131.98Q132.77 -18.09 135.05 -14.94Q137.34 -11.8 140.87 -10Q144.41 -8.2 148.59 -8.2Q152.27 -8.2 155.59 -9.35Q158.91 -10.49 161.19 -12.58L168.09 -5.94Q163.58 -2.43 158.77 -0.74Q153.96 0.94 148.1 0.94ZM131.99 -30.02H161.19Q160.52 -33.8 158.43 -36.71Q156.34 -39.62 153.33 -41.29Q150.32 -42.97 146.73 -42.97Q143.03 -42.97 139.96 -41.34Q136.89 -39.72 134.81 -36.81Q132.73 -33.9 131.99 -30.02ZM204.89 21.4Q199.24 21.4 193.9 20.11Q188.56 18.82 184.16 16.43L188.19 8.06Q192.61 10.31 196.59 11.37Q200.56 12.44 204.59 12.44Q211.16 12.44 214.56 9.45Q217.96 6.47 217.96 0.62V-4.87Q211.32 0.32 202.89 0.32Q195.76 0.32 189.91 -3.14Q184.05 -6.61 180.61 -12.58Q177.17 -18.55 177.17 -25.87Q177.17 -33.18 180.64 -39.13Q184.1 -45.07 190 -48.53Q195.9 -51.98 203.24 -51.98Q207.28 -51.98 211.09 -50.71Q214.9 -49.44 218.1 -46.99V-51.16H228.68V0.63Q228.68 10.65 222.53 16.03Q216.38 21.4 204.89 21.4ZM204.32 -8.85Q208.55 -8.85 212.08 -10.35Q215.61 -11.85 217.96 -14.62V-37Q215.61 -39.67 212.05 -41.19Q208.49 -42.7 204.36 -42.7Q199.64 -42.7 195.87 -40.49Q192.1 -38.27 189.91 -34.44Q187.72 -30.62 187.72 -25.87Q187.72 -21.07 189.92 -17.21Q192.13 -13.35 195.9 -11.1Q199.68 -8.85 204.32 -8.85ZM258.48 1Q252.59 1 248.05 -1.54Q243.52 -4.09 240.98 -8.63Q238.43 -13.17 238.43 -19.12V-51.16H249.09V-20.88Q249.09 -15.09 252.46 -11.69Q255.82 -8.29 261.43 -8.29Q265.4 -8.29 268.52 -9.98Q271.64 -11.67 273.61 -14.73V-51.16H284.33V0H273.61V-4.97Q267.67 1 258.48 1ZM310.52 0.9Q304.99 0.9 300.76 -1.08Q296.54 -3.05 294.15 -6.56Q291.76 -10.08 291.76 -14.69Q291.76 -21.98 297.29 -26.1Q302.82 -30.22 312.44 -30.22Q319.82 -30.22 326.12 -27.53V-32.62Q326.12 -37.87 323.04 -40.51Q319.96 -43.14 314.03 -43.14Q310.55 -43.14 306.77 -42.11Q302.98 -41.08 298.21 -38.82L294.28 -46.85Q300.1 -49.57 305.25 -50.86Q310.39 -52.16 315.56 -52.16Q325.62 -52.16 331.13 -47.37Q336.64 -42.59 336.64 -33.78V0H326.12V-4.26Q322.8 -1.62 318.94 -0.36Q315.07 0.9 310.52 0.9ZM301.99 -14.93Q301.99 -11.37 305.03 -9.19Q308.07 -7.01 313.03 -7.01Q316.93 -7.01 320.19 -8.11Q323.46 -9.21 326.12 -11.57V-19.99Q323.32 -21.52 320.24 -22.23Q317.15 -22.93 313.47 -22.93Q308.15 -22.93 305.07 -20.77Q301.99 -18.61 301.99 -14.93ZM346.41 0V-51.16H357.13V-44.73Q359.54 -48.37 363.07 -50.33Q366.6 -52.29 371.09 -52.29Q374.33 -52.26 376.32 -51.37V-41.81Q374.91 -42.43 373.34 -42.7Q371.78 -42.98 370.18 -42.98Q365.88 -42.98 362.5 -40.67Q359.13 -38.36 357.13 -34.04V0ZM406.15 0.76Q398.96 0.76 393.06 -2.76Q387.15 -6.28 383.71 -12.25Q380.27 -18.21 380.27 -25.63Q380.27 -33.04 383.74 -38.97Q387.2 -44.91 393.13 -48.41Q399.07 -51.92 406.4 -51.92Q410.53 -51.92 414.37 -50.68Q418.21 -49.43 421.46 -47.05V-70L432.18 -72V0H421.6V-4.77Q415.11 0.76 406.15 0.76ZM407.64 -8.49Q411.85 -8.49 415.43 -10.04Q419.01 -11.59 421.46 -14.43V-36.86Q419.05 -39.61 415.44 -41.15Q411.83 -42.7 407.64 -42.7Q402.94 -42.7 399.09 -40.49Q395.25 -38.27 393.03 -34.42Q390.82 -30.56 390.82 -25.69Q390.82 -20.83 393.04 -16.94Q395.26 -13.05 399.1 -10.77Q402.94 -8.49 407.64 -8.49Z" /></svg>}
    </span>
  );
}
