import { ArrowDownRight, ArrowRight, ArrowUpRight, Info } from "lucide-react";
import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { axisX, axisY, Chart, legend, Spark, yearLabel, type Palette } from "@/components/charts/chart";
import { Load, PageHeader, Panel, Risk, RiskDot, Skeleton } from "@/components/common";
import { Select } from "@/components/ui/controls";
import { Tip } from "@/components/ui/overlay";
import { useBoundaries, useCells, useForecast, useHistory, useOverview, useRegions, useStats } from "@/hooks/queries";
import { day, month, number, percent, period, position, RISK, stamp } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { inRange, useUi } from "@/store/ui";
import type { Kpi } from "@/types";

// The map library is large, so the KPIs render first.
const FireMap = lazy(() => import("@/components/map/fire-map").then((m) => ({ default: m.FireMap })));

const KPI_TARGET: Record<string, { to: string; cta: string }> = {
  hotspots: { to: "/monitoring", cta: "Open Global Fire Monitoring" },
  high_risk: { to: "/prediction", cta: "Open Fire Risk Prediction" },
  burned: { to: "/hotspots", cta: "Open Hotspot Intelligence" },
  risk_index: { to: "/prediction", cta: "Open Fire Risk Prediction" },
  vegetation: { to: "/vegetation", cta: "Open Vegetation Analysis" },
  sources: { to: "/system", cta: "Open System Monitoring" },
};

function KpiCard({ k, featured }: { k: Kpi; featured?: boolean }) {
  const { t } = useT();
  const d = k.value != null && k.previous != null ? k.value - k.previous : null;
  const flat = d != null && Math.abs(d) < 10 ** -k.decimals / 2;
  const worse = d != null && !flat && (d > 0) === k.higher_is_worse;
  const Icon = flat ? ArrowRight : d! > 0 ? ArrowUpRight : ArrowDownRight;
  const pct = d != null && k.previous ? Math.abs(d / k.previous) : null;
  const dest = KPI_TARGET[k.code] ?? { to: "/monitoring", cta: "View details" };

  return (
    <article
      className={cn(
        "group relative flex min-w-0 flex-col justify-between rounded-xl p-4 transition-[border-color,transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:border-primary/60 short:p-3",
        featured ? "plate-hero max-sm:col-span-2 sm:col-span-2 lg:col-span-1" : "plate",
      )}
    >
      <div>
        <div className="flex items-start justify-between gap-1.5">
          <h2 className={cn("text-xs font-semibold uppercase tracking-wider", featured ? "text-fire-text" : "text-subtle")}>
            <Link to={dest.to} aria-label={`${t(k.label)} — ${dest.cta}`} className="after:absolute after:inset-0 focus-visible:outline-none">
              {t(k.label)}
            </Link>
          </h2>
          <Tip text={<>{k.help}{k.trend_label && <span className="mt-1 block text-subtle">{k.trend_label}</span>}</>}>
            <button type="button" aria-label={t(k.label)} className="reach relative z-10 -mr-1 -mt-0.5 shrink-0 rounded-sm p-1 text-subtle transition-colors hover:text-foreground">
              <Info className="size-3.5" />
            </button>
          </Tip>
        </div>
        <p className={cn("num font-hero mt-2 font-bold leading-none tracking-tight", featured ? "text-3xl xl:text-[34px]" : "text-2xl xl:text-[26px]")}>
          {k.value == null ? <span className="font-sans text-base font-medium text-subtle">{t("Not checked yet")}</span> : number(k.value, k.decimals)}
          {k.value != null && k.unit && <span className="ml-1.5 font-sans text-xs font-medium tracking-normal text-subtle">{k.unit}</span>}
        </p>
        <p className={cn("num mt-2 flex items-start gap-1 text-xs font-medium [&_svg]:mt-0.5", d == null || flat ? "text-subtle" : worse ? "text-danger-text" : "text-success-text")}>
          {d == null ? (
            k.code === "sources" ? (k.value != null ? t("Latest check") : t("Waiting for first check")) : t("No earlier baseline")
          ) : (
            <>
              <Icon className="size-3.5 shrink-0" />
              <span>
                {pct != null ? percent(pct, pct < 0.1 ? 1 : 0) : number(Math.abs(d), k.decimals)}{" "}
                <span className="font-normal text-subtle">vs {t(k.previous_label)}</span>
              </span>
            </>
          )}
        </p>
      </div>
      <div className="pt-3">
        {k.trend.length > 1 && <Spark values={k.trend} label={k.trend_label} color={k.code === "vegetation" ? "var(--veg)" : "var(--fire)"} />}
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="code truncate text-[11.5px] text-subtle">{k.period ? period(k.period) : "No timestamp"}</p>
          <ArrowUpRight aria-hidden className="size-3.5 shrink-0 text-subtle opacity-0 transition-opacity group-hover:opacity-100 group-hover:text-primary" />
        </div>
      </div>
    </article>
  );
}

export default function Overview() {
  const o = useOverview(), { range, focus } = useUi(), go = useNavigate(), regions = useRegions().data, world = useBoundaries();
  const { t, lang } = useT();
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const f = useMemo(() => ({ date_from: range.from, date_to: range.to }), [range]);
  const stats = useStats(f), history = useHistory(), cells = useCells(), forecast = useForecast();
  const rows = useMemo(() => inRange(history.data?.rows ?? [], range), [history.data, range]);

  const timeline = useCallback((p: Palette) => ({
    legend: legend(p), grid: { top: 34 }, xAxis: axisX(p, { data: rows.map((r) => r.period), axisLabel: yearLabel(rows.length) }), yAxis: axisY(p),
    tooltip: { axisPointer: { type: "line" }, formatter: (s: { dataIndex: number }[]) => { const r = rows[s[0].dataIndex]; return `<b>${month(r.period)}</b><br>Fire density: ${number(r.fire_density, 1)} per 1,000 km²<br>Burned area: ${number(r.burned_km2)} km²<br>Unusual cells: ${number(r.anomaly_share, 1)}%`; } },
    series: [{ type: "line", name: "Fire pixels per 1,000 km² of vegetation", data: rows.map((r) => r.fire_density), showSymbol: rows.length < 3, itemStyle: { color: p.fire }, lineStyle: { width: 2 }, areaStyle: { color: p.fire, opacity: 0.1 } }],
  }), [rows]);

  const hourly = useCallback((p: Palette) => {
    const days = Object.entries(stats.data?.hourly ?? {}).slice(-2), c = days.length > 1 ? [p.subtle, p.fire] : [p.fire];
    return { legend: legend(p), grid: { top: 34 }, tooltip: { valueFormatter: (v: number) => number(v) }, xAxis: axisX(p, { data: Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`), axisLabel: { interval: 5 } }), yAxis: axisY(p),
      series: days.map(([d, v], i) => ({ type: "line", name: day(d), data: v, showSymbol: false, itemStyle: { color: c[i] }, lineStyle: { width: 2 } })) };
  }, [stats.data]);

  const countries = useCallback((p: Palette) => {
    const c = (stats.data?.countries ?? []).slice(0, 10).reverse();
    return { grid: { right: 44 }, tooltip: { axisPointer: { type: "shadow" }, formatter: (s: { dataIndex: number }[]) => { const x = c[s[0].dataIndex]; return `<b>${x.name}</b><br>${number(x.count)} detections<br>${number(x.frp)} MW in total`; } }, xAxis: { ...axisY(p), splitNumber: 3 }, yAxis: axisX(p, { data: c.map((x) => x.name), axisLabel: { color: p.text, fontSize: 13, hideOverlap: false, width: 130, overflow: "truncate" } }),
      series: [{ type: "bar", data: c.map((x) => x.count), barWidth: "62%", itemStyle: { color: p.fire, borderRadius: [0, 4, 4, 0] }, label: { show: true, position: "right", color: p.subtle, fontSize: 12, formatter: (x: { value: number }) => number(x.value) } }] };
  }, [stats.data]);

  const compareMonths = useMemo(() => {
    const all = history.data?.rows.filter((r) => r.fire_density != null) ?? [];
    const seen = [...new Set(all.map((r) => r.period.slice(5, 7)))].sort();
    const loc = lang === "id" ? "id-ID" : "en-GB";
    return seen.map((m) => ({
      value: m,
      label: new Date(Date.UTC(2026, Number(m) - 1, 1)).toLocaleDateString(loc, { month: "long", timeZone: "UTC" }),
    }));
  }, [history.data, lang]);

  const compare = useMemo(() => {
    const all = history.data?.rows.filter((r) => r.fire_density != null) ?? [];
    const last = all.at(-1);
    if (!last) return null;
    const code = selectedMonth && compareMonths.some((m) => m.value === selectedMonth) ? selectedMonth : last.period.slice(5, 7);
    const matches = all.filter((r) => r.period.slice(5, 7) === code);
    const name = compareMonths.find((m) => m.value === code)?.label ?? month(last.period);
    return { code, name, rows: matches };
  }, [history.data, selectedMonth, compareMonths]);

  const historical = useCallback((p: Palette) => {
    const r = compare?.rows ?? [], past = r.slice(0, -1), mean = past.reduce((a, x) => a + x.fire_density!, 0) / (past.length || 1);
    return { tooltip: { axisPointer: { type: "shadow" }, valueFormatter: (v: number) => `${number(v, 1)} per 1,000 km²` }, xAxis: axisX(p, { data: r.map((x) => x.period.slice(0, 4)) }), yAxis: axisY(p),
      series: [{ type: "bar", name: "Fire density", data: r.map((x, i) => ({ value: x.fire_density, itemStyle: { color: i === r.length - 1 ? p.fire : p.subtle, opacity: i === r.length - 1 ? 1 : 0.45 } })), barWidth: "58%", itemStyle: { borderRadius: [4, 4, 0, 0] }, markLine: { silent: true, symbol: "none", data: [{ yAxis: mean }], lineStyle: { color: p.text, type: "dashed" }, label: { formatter: `Mean ${number(mean, 1)}`, color: p.text, position: "insideEndTop", fontSize: 12 } } }] };
  }, [compare]);

  const elevated = useCallback((p: Palette) => {
    const r = (forecast.data?.rows ?? []).slice(-13);
    return { grid: { top: 8 }, tooltip: { axisPointer: { type: "shadow" }, valueFormatter: (v: number) => `${v} cells` }, xAxis: axisX(p, { data: r.map((x) => x.period), axisLabel: { interval: 3, formatter: (v: string) => new Date(v).toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }) } }), yAxis: axisY(p, { splitNumber: 2 }),
      series: [1, 2, 3].map((i) => ({ type: "bar", stack: "a", name: RISK[i], data: r.map((x) => x.levels[i]), barWidth: "66%", itemStyle: { color: p.risk[i], borderColor: p.surface, borderWidth: 1 } })) };
  }, [forecast.data]);

  const levels = forecast.data?.rows.at(-1)?.levels ?? [], total = levels.reduce((a, b) => a + b, 0);
  const latestDensity = rows.at(-1);
  const topCountry = stats.data?.countries[0];

  return (
    <div>
      <PageHeader title={t("Global Wildfire Intelligence")} description={t("Monitor, analyze, and predict wildfire activity across the globe.")}>
        <dl className="text-sm md:text-right short:flex short:gap-5">
          <div className="flex items-baseline gap-2 md:justify-end"><dt className="text-xs font-medium uppercase tracking-wide text-subtle">{t("Latest detection")}</dt><dd className="code">{stamp(o.data?.latest_detection)}</dd></div>
          <div className="flex items-baseline gap-2 max-md:hidden md:justify-end"><dt className="text-xs font-medium uppercase tracking-wide text-subtle">{t("Data updated")}</dt><dd className="code">{stamp(o.data?.last_update)}</dd></div>
        </dl>
      </PageHeader>

      {/* Unified Executive KPI Strip — zero hidden horizontal scroll on mobile, cohesive top row on desktop */}
      <Load q={o} kind="kpi" height={150}>
        {(d) => (
          <section aria-label="Key wildfire indicators" className="grid grid-cols-2 gap-3 lg:grid-cols-5 short:gap-2.5">
            {d.kpis.map((k, idx) => <KpiCard key={k.code} k={k} featured={idx === 0} />)}
          </section>
        )}
      </Load>

      {/* Main Split Geospatial Workspace — active from lg (1024px) */}
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_370px] short:mt-3 short:grid-cols-[minmax(0,1fr)_270px] short:gap-3">
        <Panel flush className="overflow-hidden">
          <Suspense fallback={<Skeleton className="stage lg:h-full lg:min-h-[560px]" />}>
            <FireMap
              filters={f}
              focus={focus}
              initial={{ cells: true }}
              className="stage lg:h-full lg:min-h-[560px]"
              onCountry={(iso) => {
                const c = regions?.countries.find((x) => x.iso3 === iso);
                if (c && world.data) go(`/monitoring?country=${c.id}`);
              }}
            />
          </Suspense>
        </Panel>

        <Panel
          title={`${t("Predicted risk")}${o.data?.forecast_period ? `, ${month(o.data.forecast_period)}` : ""}`}
          note={t("600 sample cells worldwide")}
          className="short:max-lg:h-[calc(100dvh-96px)] short:max-lg:min-h-[220px] short:max-lg:overflow-y-auto"
        >
          {!total ? (
            <Skeleton className="h-40" />
          ) : (
            <>
              <div className="flex h-3.5 gap-[2px] overflow-hidden rounded-sm">
                {levels.map((n, i) => (
                  <span key={i} title={`${t(RISK[i])}: ${n}`} style={{ flexGrow: n, minWidth: n ? 4 : 0, background: `var(--risk-${i})` }} />
                ))}
              </div>
              <ul className="num mt-2.5 text-sm">
                {levels.map((n, i) => (
                  <li key={i} className="flex items-center gap-2 py-1">
                    <RiskDot level={i} />{t(RISK[i])}
                    <span className="ml-auto font-semibold">{n}</span>
                    <span className="w-14 text-right text-subtle">{percent(n / total, 1)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <h3 className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wider text-subtle">{t("Cells above Low, by target month")}</h3>
          <Load q={forecast} kind="chart" height={112}>
            {() => (
              <Chart
                option={elevated}
                height={112}
                label="Sample cells rated above Low in the last 13 target months"
                summary={total ? `${total - (levels[0] ?? 0)} of ${total} cells are currently rated Moderate risk or higher.` : undefined}
              />
            )}
          </Load>
          <h3 className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wider text-subtle">{t("Highest predicted cells")}</h3>
          <Load q={cells} kind="table" height={108}>
            {(d) => (
              <ul className="text-sm">
                {d.items.slice(0, 4).map((c) => (
                  <li key={c.id} className="border-t first:border-0">
                    <Link to={`/prediction?cell=${c.id}`} className="flex items-center justify-between gap-3 py-2 pointer-coarse:py-2.5 hover:underline">
                      <span className="truncate font-medium" title={position(c.latitude, c.longitude)}>{c.country}</span>
                      <Risk level={c.risk_level} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Load>
        </Panel>
      </div>

      {/* Analytical Charts Grid */}
      <div className="mt-4 grid gap-4 lg:grid-cols-12 short:mt-3 short:gap-3">
        <Panel title={t("Fire activity over time")} note={`${o.data?.sensor ?? "Satellite"}`} className="lg:col-span-7">
          <Load q={history} kind="chart" height={250}>
            {() =>
              rows.length ? (
                <Chart
                  option={timeline}
                  height={250}
                  label={t("Fire activity over time")}
                  summary={latestDensity ? `Latest recorded period ${month(latestDensity.period)} had a fire density of ${number(latestDensity.fire_density, 1)} pixels per 1,000 square kilometres.` : undefined}
                />
              ) : (
                <p className="py-16 text-center text-subtle">{t("No months fall inside the selected date range.")}</p>
              )
            }
          </Load>
        </Panel>
        <Panel title={t("Detections by hour")} note={t("VIIRS, UTC, last two stored days")} className="lg:col-span-5">
          <Load q={stats} kind="chart" height={250} empty={(d) => !d.total && <p className="py-16 text-center text-subtle">{t("No detections in the selected date range.")}</p>}>
            {() => <Chart option={hourly} height={250} label={t("Detections by hour")} summary={stats.data ? `Total of ${number(stats.data.total)} detections across the selected window.` : undefined} />}
          </Load>
        </Panel>
        <Panel title={t("Detections by country")} note={t("Ten countries with the most detections")} className="lg:col-span-6">
          <Load q={stats} kind="chart" height={310} empty={(d) => !d.total && <p className="py-16 text-center text-subtle">{t("No detections in the selected date range.")}</p>}>
            {() => (
              <Chart
                option={countries}
                height={310}
                label={t("Detections by country")}
                summary={topCountry ? `${topCountry.name} leads with ${number(topCountry.count)} detections and ${number(topCountry.frp)} megawatts total radiative power.` : undefined}
                onSelect={(e) => {
                  const c = [...stats.data!.countries.slice(0, 10)].reverse()[e.dataIndex];
                  go(`/monitoring?country=${c.id}`);
                }}
              />
            )}
          </Load>
        </Panel>
        <Panel
          title={compare ? `${compare.name} — ${t("Historical comparison")}` : t("Historical comparison")}
          note={t("Fire pixels per 1,000 km² of vegetation, same month")}
          className="lg:col-span-6"
          action={
            compareMonths.length > 1 && (
              <Select
                className="h-9 w-36"
                label={t("Month")}
                value={compare?.code ?? null}
                onChange={setSelectedMonth}
                options={compareMonths}
              />
            )
          }
        >
          <Load q={history} kind="chart" height={310}>
            {() => <Chart option={historical} height={310} label={t("Historical comparison")} />}
          </Load>
        </Panel>
      </div>
    </div>
  );
}
