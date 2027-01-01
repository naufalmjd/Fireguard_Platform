import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Columns3, Download, Eye, FilterX, LoaderCircle, Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { Badge, Empty, Load, PageHeader, Panel, Risk, Table, Td } from "@/components/common";
import { FireMap } from "@/components/map/fire-map";
import { HotspotCard } from "@/components/map/hotspot-card";
import { Button } from "@/components/ui/button";
import { CheckRow, Select } from "@/components/ui/controls";
import { Input, Label } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTrigger, Menu, MenuCheck, MenuContent, MenuItem, MenuTrigger, TermTip } from "@/components/ui/overlay";
import { useHotspots, useRegions, type HotspotFilters } from "@/hooks/queries";
import { download } from "@/lib/api";
import { confidence, latitude, longitude, number, RISK, stamp } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn, saveFile, useMediaQuery } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { useUi } from "@/store/ui";
import type { Hotspot } from "@/types";

const COLUMNS: { key: string; label: React.ReactNode; menuLabel: string; sort?: string; cell: (h: Hotspot) => React.ReactNode; right?: boolean }[] = [
  { key: "code", label: "Hotspot ID", menuLabel: "Hotspot ID", sort: "id", cell: (h) => <span className="code whitespace-nowrap font-medium">{h.code}</span> },
  { key: "country", label: "Country", menuLabel: "Country", sort: "country", cell: (h) => h.country ?? <span className="text-subtle">Offshore</span> },
  { key: "position", label: "Coordinates", menuLabel: "Coordinates", sort: "latitude", cell: (h) => <span className="code whitespace-nowrap">{latitude(h.latitude)}, {longitude(h.longitude)}</span> },
  { key: "confidence", label: "Confidence", menuLabel: "Confidence", sort: "confidence", cell: (h) => <span className="whitespace-nowrap">{confidence(h.confidence)}</span> },
  { key: "brightness", label: "Brightness (K)", menuLabel: "Brightness (K)", sort: "brightness_k", right: true, cell: (h) => number(h.brightness_k, 1) },
  {
    key: "frp",
    menuLabel: "Power (MW)",
    label: <TermTip term="Power (MW)" explanation="Fire Radiative Power (FRP) in megawatts measures the rate of radiant heat output from the active fire pixel." />,
    sort: "frp_mw",
    right: true,
    cell: (h) => number(h.frp_mw, 1),
  },
  { key: "risk", label: "Risk level", menuLabel: "Risk level", sort: "risk_level", cell: (h) => <Risk level={h.risk_level} /> },
  { key: "time", label: "Acquired", menuLabel: "Acquired", sort: "acquired_at", cell: (h) => <span className="code whitespace-nowrap">{stamp(h.acquired_at)}</span> },
  { key: "source", label: "Source", menuLabel: "Source", sort: "satellite", cell: (h) => <span className="whitespace-nowrap">{h.satellite} VIIRS</span> },
];
const INTENSITY = [["low", "Low, under 10 MW"], ["medium", "Medium, 10 to 50 MW"], ["high", "High, 50 to 200 MW"], ["extreme", "Extreme, over 200 MW"]] as const;
const toggle = <T,>(l: T[] | undefined, v: T, on: boolean) => (on ? [...(l ?? []), v] : (l ?? []).filter((x) => x !== v));

export default function Monitoring() {
  const [url, setUrl] = useSearchParams(), { range, focus } = useUi(), downloads = useAuth((s) => s.downloads), regions = useRegions().data;
  const { t } = useT();
  const small = useMediaQuery("(max-width: 1023px)");
  const [f, setF] = useState<HotspotFilters>({ risk: [], intensity: [] }), [text, setText] = useState(""), [q, setQ] = useState(""), [filterOpen, setFilterOpen] = useState(false);
  const [page, setPage] = useState(1), [size, setSize] = useState(25), [sort, setSort] = useState("frp_mw"), [desc, setDesc] = useState(true), [hidden, setHidden] = useState<string[]>(["brightness", "source"]);
  const [selected, setSelected] = useState<number | null>(null), [target, setTarget] = useState<{ latitude: number; longitude: number; zoom?: number; key: number } | null>(null), [busy, setBusy] = useState(false), [detail, setDetail] = useState<number | null>(null);

  const country = url.get("country") ? Number(url.get("country")) : null;
  const countryObj = regions?.countries.find((c) => c.id === country);
  const iso = countryObj?.iso3 ?? null;
  const setCountry = (id: number | null) => { setUrl(id ? { country: String(id) } : {}, { replace: true }); setPage(1); };

  useEffect(() => { const t = setTimeout(() => { setQ(text.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [text]);
  useEffect(() => setPage(1), [range, country]);
  useEffect(() => { if (focus?.hotspot) setSelected(focus.hotspot); }, [focus]);

  const filters = useMemo<HotspotFilters>(() => ({ ...f, country_id: country, date_from: range.from, date_to: range.to, q: q || undefined }), [f, country, range, q]);
  const list = useHotspots(filters, page, size, sort, desc ? "desc" : "asc"), set = (p: Partial<HotspotFilters>) => { setF((x) => ({ ...x, ...p })); setPage(1); };
  const active = [f.world_id, f.satellite, f.confidence, f.daynight, country].filter(Boolean).length + (f.risk?.length ?? 0) + (f.intensity?.length ?? 0);
  const clear = () => { setF({ risk: [], intensity: [] }); setText(""); setCountry(null); };
  const pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / size)), cols = COLUMNS.filter((c) => !hidden.includes(c.key));
  const searching = text.trim() !== q || list.isFetching;

  const choose = (h: Hotspot) => {
    setSelected(h.id);
    setTarget({ latitude: h.latitude, longitude: h.longitude, zoom: 8, key: Date.now() });
    if (small) document.getElementById("fire-map")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  async function save(format: "csv" | "geojson") {
    setBusy(true);
    try { saveFile(await download("/hotspots/export", { ...filters, format } as never), `fireguard_hotspots.${format}`); toast.success(`${number(list.data?.total)} detections exported as ${format === "csv" ? "CSV" : "GeoJSON"}`); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }

  const panel = (
    <div className="grid gap-4">
      <div><Label>{t("World region")}</Label><Select label={t("World region")} all={t("All regions")} value={f.world_id ? String(f.world_id) : null} onChange={(v) => { set({ world_id: v ? +v : null }); if (v) setCountry(null); }} options={(regions?.world ?? []).map((r) => ({ value: String(r.id), label: r.name }))} /></div>
      <div><Label>{t("Country")}</Label><Select label={t("Country")} all={t("All countries")} value={country ? String(country) : null} onChange={(v) => { setCountry(v ? +v : null); if (v) set({ world_id: null }); }} options={(regions?.countries ?? []).filter((c) => !f.world_id || c.world_id === f.world_id).map((r) => ({ value: String(r.id), label: r.name }))} /></div>
      <div className="grid grid-cols-2 gap-3">
        <div><Label>{t("Satellite")}</Label><Select label={t("Satellite")} all={t("Both")} value={f.satellite ?? null} onChange={(satellite) => set({ satellite })} options={[{ value: "N20", label: "NOAA-20" }, { value: "N21", label: "NOAA-21" }]} /></div>
        <div><Label>{t("Time of day")}</Label><Select label={t("Time of day")} all={t("Day and night")} value={f.daynight ?? null} onChange={(daynight) => set({ daynight })} options={[{ value: "day", label: t("Day") }, { value: "night", label: t("Night") }]} /></div>
      </div>
      <div>
        <Label>{t("Confidence")}</Label>
        <Select label={t("Confidence")} all={t("Any stored")} value={f.confidence ?? null} onChange={(v) => set({ confidence: v })} options={[{ value: "nominal_high", label: t("Nominal or high") }, { value: "nominal", label: t("Nominal") }, { value: "high", label: t("High") }]} />
        <p className="mt-1 text-xs text-subtle">Historical archives combine nominal and high classes; live satellite passes separate them.</p>
      </div>
      <fieldset><legend className="text-sm font-medium">{t("Radiative power")}</legend>{INTENSITY.map(([v, l]) => <CheckRow key={v} checked={!!f.intensity?.includes(v)} onChange={(on) => set({ intensity: toggle(f.intensity, v as string, on) })}>{l}</CheckRow>)}</fieldset>
      <fieldset><legend className="text-sm font-medium">{t("Predicted risk")}</legend>{RISK.map((r, i) => <CheckRow key={r} checked={!!f.risk?.includes(i)} onChange={(on) => set({ risk: toggle(f.risk, i, on) })}><Risk level={i} /></CheckRow>)}<p className="text-xs text-subtle">Available for detections inside the 600 global sample cells.</p></fieldset>
      <Button variant="outline" onClick={clear} disabled={!active && !text}><FilterX />{t("Clear all filters")}</Button>
    </div>
  );

  return (
    <>
      <PageHeader title={t("Global Fire Monitoring")} description={t("Every stored VIIRS detection. Select any row to fly to its position, or use the inspect button for full telemetry.")}>
        <Dialog open={filterOpen} onOpenChange={setFilterOpen}>
          <DialogTrigger asChild>
            <Button variant={active > 0 ? "default" : "outline"} size="sm">
              <SlidersHorizontal />{t("Filters")}{active > 0 && ` (${active})`}
            </Button>
          </DialogTrigger>
          <DialogContent title={t("Filter detections")} side={small ? "bottom" : "right"}>{panel}</DialogContent>
        </Dialog>
        {active > 0 && (
          <Button variant="ghost" size="sm" onClick={clear}>
            <FilterX />{t("Reset")}
          </Button>
        )}
      </PageHeader>

      {countryObj && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Badge tone="primary">
            Country: {countryObj.name}
            <button type="button" aria-label={`Clear ${countryObj.name} filter`} onClick={() => setCountry(null)} className="ml-1 rounded-sm hover:text-foreground">
              <X className="size-3" />
            </button>
          </Badge>
        </div>
      )}

      {/* Split Workbench Layout on xl+: Map on Left & Scrollable Table on Right to eliminate yo-yo scrolling */}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.04fr)_minmax(0,1fr)]">
        <div id="fire-map" className="scroll-mt-20 xl:sticky xl:top-18">
          <Panel flush className="overflow-hidden">
            <FireMap
              filters={filters}
              country={iso}
              className="stage xl:h-[calc(100dvh-160px)] xl:min-h-[540px]"
              selected={selected}
              onSelect={setSelected}
              focus={target ?? focus}
              onCountry={(i) => setCountry(regions?.countries.find((c) => c.iso3 === i)?.id ?? null)}
            />
          </Panel>
        </div>

        <Panel flush className="min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b p-3 md:px-4">
            <div className="relative min-w-0 grow sm:max-w-72">
              <Search className="pointer-events-none absolute left-3 top-3 size-4 text-subtle" />
              <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Country, ID or coordinates" aria-label="Search detections" className="pl-9 pr-8" />
              {searching ? (
                <LoaderCircle className="pointer-events-none absolute right-2.5 top-3 size-4 animate-spin text-subtle" />
              ) : text ? (
                <button type="button" aria-label="Clear search" onClick={() => setText("")} className="absolute right-2 top-2 grid size-6 place-items-center rounded-sm text-subtle hover:bg-muted hover:text-foreground">
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>
            <span role="status" className="num text-xs font-medium text-subtle max-sm:order-last max-sm:w-full sm:ml-auto sm:text-sm">
              {list.data ? `${number(list.data.total)} detections` : ""}
            </span>
            <Menu>
              <MenuTrigger asChild><Button variant="outline" size="iconSm" aria-label="Choose columns" title="Choose visible columns"><Columns3 /></Button></MenuTrigger>
              <MenuContent>
                {COLUMNS.map((c) => (
                  <MenuCheck key={c.key} checked={!hidden.includes(c.key)} disabled={cols.length === 1 && !hidden.includes(c.key)} onCheckedChange={(v) => setHidden((h) => (v ? h.filter((x) => x !== c.key) : [...h, c.key]))}>
                    {c.menuLabel}
                  </MenuCheck>
                ))}
              </MenuContent>
            </Menu>
            {downloads && (
              <Menu>
                <MenuTrigger asChild><Button variant="outline" size="sm" disabled={busy || !list.data?.total}>{busy ? <LoaderCircle className="animate-spin" /> : <Download />}Export</Button></MenuTrigger>
                <MenuContent>
                  <MenuItem onSelect={() => save("csv")}>CSV</MenuItem>
                  <MenuItem onSelect={() => save("geojson")}>GeoJSON</MenuItem>
                </MenuContent>
              </Menu>
            )}
          </div>

          <Load
            q={list}
            kind="table"
            height={440}
            empty={(d) =>
              !d.total && (
                <Empty title="No detections match these filters">
                  {range.from || range.to ? "The stored detections cover only the most recent days. Try resetting the global date filter in the top bar." : "Remove a filter or try another search term."}
                  <div className="mt-3"><Button size="sm" variant="outline" onClick={clear}>Clear filters</Button></div>
                </Empty>
              )
            }
          >
            {(d) => (
              <>
                <Table
                  className={cn("xl:max-h-[calc(100dvh-280px)] xl:overflow-y-auto", list.isPlaceholderData && "opacity-60 transition-opacity")}
                  head={
                    <>
                      {cols.map((c) => (
                        <th key={c.key} scope="col" aria-sort={sort === c.sort ? (desc ? "descending" : "ascending") : undefined} className="border-b bg-muted/35 px-3 py-1.5 text-left first:pl-4 md:first:pl-5">
                          <div className={cn("flex items-center gap-1 whitespace-nowrap text-xs font-semibold uppercase tracking-wider text-subtle", c.right && "justify-end")}>
                            {typeof c.label === "string" ? t(c.label) : c.label}
                            <button
                              type="button"
                              aria-label={`Sort by ${c.menuLabel}`}
                              onClick={() => { if (sort === c.sort) setDesc(!desc); else { setSort(c.sort!); setDesc(true); } setPage(1); }}
                              className="reach inline-flex size-6 items-center justify-center rounded-sm hover:bg-muted hover:text-foreground"
                            >
                              {sort === c.sort ? (desc ? <ArrowDown className="size-3.5 text-primary" /> : <ArrowUp className="size-3.5 text-primary" />) : <ArrowDown className="size-3 opacity-35" />}
                            </button>
                          </div>
                        </th>
                      ))}
                      <th scope="col" className="border-b bg-muted/35 px-3 py-1.5 text-right text-xs font-semibold uppercase tracking-wider text-subtle last:pr-4 md:last:pr-5">
                        <span className="sr-only">Inspect details</span>
                      </th>
                    </>
                  }
                >
                  {d.items.map((h) => (
                    <tr
                      key={h.id}
                      tabIndex={0}
                      aria-selected={selected === h.id}
                      onClick={() => choose(h)}
                      onDoubleClick={() => setDetail(h.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") choose(h);
                        if (e.key === " ") { e.preventDefault(); setDetail(h.id); }
                      }}
                      className={cn("cursor-pointer transition-colors hover:bg-muted/70", selected === h.id && "bg-accent")}
                    >
                      {cols.map((c) => <Td key={c.key} className={c.right ? "text-right" : ""}>{c.cell(h)}</Td>)}
                      <Td className="w-10 text-right">
                        <Button
                          variant="ghost"
                          size="iconSm"
                          aria-label={`Inspect details for ${h.code}`}
                          title="Open detection telemetry"
                          onClick={(e) => { e.stopPropagation(); setDetail(h.id); }}
                        >
                          <Eye className="size-4 text-subtle" />
                        </Button>
                      </Td>
                    </tr>
                  ))}
                </Table>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t p-3 text-sm md:px-4">
                  <div className="flex items-center gap-2">
                    <span className="text-subtle">{t("Rows")}</span>
                    <Select label={t("Rows")} className="h-9 pointer-coarse:h-11 w-20" value={String(size)} onChange={(v) => { setSize(+v!); setPage(1); }} options={[10, 25, 50, 100].map((n) => ({ value: String(n), label: String(n) }))} />
                  </div>
                  <div className="num flex items-center gap-2">
                    <Button size="iconSm" variant="outline" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft /></Button>
                    <span>Page {number(page)} of {number(pages)}</span>
                    <Button size="iconSm" variant="outline" aria-label="Next page" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRight /></Button>
                  </div>
                </div>
              </>
            )}
          </Load>
        </Panel>
      </div>
      <Dialog open={detail != null} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent title={t("Detection telemetry")}>{detail != null && <HotspotCard id={detail} onClose={() => setDetail(null)} className="w-full p-0" />}</DialogContent>
      </Dialog>
    </>
  );
}
