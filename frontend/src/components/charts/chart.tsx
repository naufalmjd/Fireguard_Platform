import { BarChart, HeatmapChart, LineChart, ScatterChart } from "echarts/charts";
import { DataZoomInsideComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, VisualMapComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { SVGRenderer } from "echarts/renderers";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useUi } from "@/store/ui";

echarts.use([BarChart, LineChart, HeatmapChart, ScatterChart, GridComponent, TooltipComponent, LegendComponent, VisualMapComponent, DataZoomInsideComponent, MarkLineComponent, SVGRenderer]);

export interface Palette { text: string; subtle: string; grid: string; surface: string; raised: string; primary: string; veg: string; fire: string; danger: string; warning: string; info: string; risk: string[]; ramp: string[] }
export function palette(): Palette {
  const s = getComputedStyle(document.documentElement), v = (n: string) => s.getPropertyValue(n).trim();
  const dark = document.documentElement.classList.contains("dark");
  return {
    text: v("--foreground"),
    subtle: v("--subtle"),
    grid: v("--grid"),
    surface: v("--surface"),
    raised: v("--raised"),
    primary: v("--data"),
    veg: v("--veg"),
    fire: v("--fire"),
    danger: v("--danger"),
    warning: v("--warning"),
    info: v("--info"),
    risk: [0, 1, 2, 3].map((i) => v(`--risk-${i}`)),
    ramp: dark
      ? ["#1d2c47", "#5a4537", "#b46f30", "#f09436", "#ffeed8"]
      : ["#e8e5dc", "#f2d3ae", "#db944c", "#b85c16", "#5c2f0a"],
  };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Option = any;
const font = "Inter Variable, system-ui, sans-serif";
export const axisX = (p: Palette, extra: Option = {}): Option => ({ type: "category", axisLine: { lineStyle: { color: p.grid } }, axisTick: { show: false }, axisLabel: { color: p.subtle, fontSize: 12, hideOverlap: true, ...extra.axisLabel }, ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== "axisLabel")) });
export const axisY = (p: Palette, extra: Option = {}): Option => ({ type: "value", splitNumber: 4, splitLine: { lineStyle: { color: p.grid } }, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: p.subtle, fontSize: 12, formatter: (v: number) => (Math.abs(v) >= 10000 ? v.toLocaleString("en-US", { notation: "compact" }) : v.toLocaleString("en-US")), ...extra.axisLabel }, ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== "axisLabel")) });
export const legend = (p: Palette, extra: Option = {}): Option => ({ top: 0, left: 0, itemWidth: 18, itemHeight: 3, itemGap: 16, icon: "rect", textStyle: { color: p.text, fontSize: 13 }, ...extra });
/** Shows the year once, at the first month of each year in view. */
export const yearLabel = (n: number) => ({ interval: (i: number, v: string) => (n > 40 ? v.slice(5, 7) === "01" : n > 14 ? i % 6 === 0 : true), formatter: (v: string) => (n > 40 ? v.slice(0, 4) : new Date(v).toLocaleDateString("en-GB", { month: "short", year: n > 14 ? "numeric" : "2-digit", timeZone: "UTC" })) });

export function Chart({
  option,
  height = 240,
  label,
  summary,
  className,
  onSelect,
}: {
  option: (p: Palette) => Option;
  height?: number;
  label: string;
  summary?: string;
  className?: string;
  onSelect?: (e: { name: string; dataIndex: number; seriesName?: string; data: unknown }) => void;
}) {
  const box = useRef<HTMLDivElement>(null), chart = useRef<echarts.ECharts | null>(null), dark = useUi((s) => s.dark);
  const select = useRef(onSelect);
  select.current = onSelect;
  useEffect(() => {
    const c = (chart.current = echarts.init(box.current!, null, { renderer: "svg" }));
    c.on("click", (e) => select.current?.(e as never));
    const o = new ResizeObserver(() => c.resize({ animation: { duration: 0 } }));
    o.observe(box.current!);
    return () => { o.disconnect(); c.dispose(); };
  }, []);
  useEffect(() => {
    const p = palette(), o = option(p);
    chart.current!.setOption({
      textStyle: { fontFamily: font, color: p.subtle },
      animationDuration: 320,
      animation: !matchMedia("(prefers-reduced-motion: reduce)").matches,
      ...o,
      grid: { left: 4, right: 8, top: 12, bottom: 4, containLabel: true, ...o.grid },
      tooltip: { confine: true, backgroundColor: p.raised, borderColor: p.grid, padding: [8, 12], textStyle: { color: p.text, fontSize: 13.5, fontFamily: font }, extraCssText: "border-radius:10px;box-shadow:var(--shadow-pop)", trigger: "axis", ...o.tooltip },
    }, true);
  }, [option, dark]);
  return (
    <div className={cn("relative w-full min-w-0", className)}>
      {summary && <p className="sr-only">{summary}</p>}
      <div ref={box} role="img" aria-label={summary ? `${label}. ${summary}` : label} style={{ height }} className={cn("w-full min-w-0", onSelect && "cursor-pointer")} />
    </div>
  );
}

/** Trend line for the indicators. */
export function Spark({ values, label, color = "var(--data)" }: { values: number[]; label: string; color?: string }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values), w = 120, h = 30;
  const xy = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - ((v - lo) / (hi - lo || 1)) * (h - 6)]);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={label} className="h-8 w-full overflow-visible">
      <path d={`${d}L${w} ${h}L0 ${h}Z`} fill={color} opacity={0.14} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}
