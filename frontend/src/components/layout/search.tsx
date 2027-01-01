import { useQuery } from "@tanstack/react-query";
import { Clock, CornerDownLeft, Flame, Globe2, MapPin, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { useRegions } from "@/hooks/queries";
import { get } from "@/lib/api";
import { number, position, stamp } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { cn, parseCoordinates } from "@/lib/utils";
import { useUi } from "@/store/ui";
import type { HotspotPage } from "@/types";
import { useNav } from "./nav";

type GroupName = "Recent" | "Coordinates" | "Hotspots" | "Countries" | "Pages";
interface RowItem {
  key: string;
  group: GroupName;
  icon: typeof Search;
  title: string;
  note: string;
  run: () => void;
}

export function SearchDialog() {
  const { search, setSearch, setFocus, recentSearches, addRecentSearch, clearRecentSearches } = useUi();
  const { t: tr } = useT();
  const go = useNavigate(), regions = useRegions(), nav = useNav(), [q, setQ] = useState(""), [i, setI] = useState(0);
  const t = q.trim().toLowerCase(), id = /^(?:(?:n20|n21|n)-\d{8}-)?\d{1,9}$/i.test(t);
  const hot = useQuery({ queryKey: ["search", t], enabled: search && id, queryFn: ({ signal }) => get<HotspotPage>("/hotspots", { q: t, page_size: 5 }, signal) });

  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearch(true); } };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [setSearch]);
  useEffect(() => { if (!search) setQ(""); }, [search]);
  useEffect(() => setI(0), [t]);

  const rows = useMemo<RowItem[]>(() => {
    const out: RowItem[] = [], c = parseCoordinates(q);
    if (!t && recentSearches.length) {
      recentSearches.forEach((r) =>
        out.push({
          key: `recent-${r.key}`,
          group: "Recent",
          icon: Clock,
          title: r.title,
          note: r.note,
          run: () => {
            if (r.focus) setFocus(r.focus);
            go(r.to);
          },
        }),
      );
    }
    if (c) {
      const title = `Go to ${position(c.latitude, c.longitude)}`;
      const focus = { ...c, zoom: 6 };
      out.push({
        key: "xy",
        group: "Coordinates",
        icon: MapPin,
        title,
        note: "Open position on Global Fire Monitoring map",
        run: () => {
          addRecentSearch({ key: `xy-${c.latitude}-${c.longitude}`, title, note: "Coordinates", to: "/monitoring", focus });
          setFocus(focus);
          go("/monitoring");
        },
      });
    }
    hot.data?.items.forEach((h) => {
      const note = `${h.country ?? "Offshore"}, ${stamp(h.acquired_at)}, ${number(h.frp_mw, 1)} MW`;
      const focus = { latitude: h.latitude, longitude: h.longitude, zoom: 8, hotspot: h.id };
      out.push({
        key: h.code,
        group: "Hotspots",
        icon: Flame,
        title: h.code,
        note,
        run: () => {
          addRecentSearch({ key: h.code, title: h.code, note, to: "/monitoring", focus });
          setFocus(focus);
          go("/monitoring");
        },
      });
    });
    if (t && !id && !c) {
      regions.data?.countries
        .filter((r) => r.name.toLowerCase().includes(t) || r.iso3.toLowerCase() === t)
        .slice(0, 6)
        .forEach((r) => {
          const to = `/monitoring?country=${r.id}`;
          out.push({
            key: r.iso3,
            group: "Countries",
            icon: Globe2,
            title: r.name,
            note: `Detections in ${r.name} (${r.iso3})`,
            run: () => {
              addRecentSearch({ key: r.iso3, title: r.name, note: "Country detections", to });
              go(to);
            },
          });
        });
    }
    nav
      .filter((n) => !t || n.label.toLowerCase().includes(t) || n.group.toLowerCase().includes(t))
      .slice(0, t ? 5 : 11)
      .forEach((n) =>
        out.push({
          key: n.to,
          group: "Pages",
          icon: n.icon,
          title: n.label,
          note: `${n.group} section`,
          run: () => go(n.to),
        }),
      );
    return out;
  }, [q, t, id, hot.data, regions.data, nav, recentSearches, addRecentSearch, go, setFocus]);

  const pick = (k: number) => { rows[k]?.run(); setSearch(false); };

  return (
    <Dialog open={search} onOpenChange={setSearch}>
      <DialogContent title={tr("Quick jump & search")} description={tr("Country name, ISO code, hotspot ID, coordinates or page")} className="top-[10dvh] w-[min(94vw,600px)] translate-y-0">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-subtle" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Indonesia, IDN, N20-20261228-000120 or -2.5, 113.9"
            aria-label="Search"
            role="combobox"
            aria-expanded
            aria-controls="search-list"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setI((v) => Math.min(v + 1, rows.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setI((v) => Math.max(v - 1, 0)); }
              if (e.key === "Enter" && rows[i]) pick(i);
            }}
            className="h-11 w-full rounded-md border border-input bg-background pl-9 pr-9 text-sm outline-none focus:border-ring"
          />
          {q && (
            <button type="button" aria-label="Clear search" onClick={() => setQ("")} className="absolute right-2.5 top-2.5 grid size-6 place-items-center rounded-sm text-subtle hover:bg-muted hover:text-foreground">
              <X className="size-3.5" />
            </button>
          )}
        </div>
        <div id="search-list" role="listbox" className="scroll-slim mt-3 max-h-[48dvh] overflow-y-auto">
          {rows.map((r, k) => {
            const showHeader = k === 0 || rows[k - 1].group !== r.group;
            return (
              <div key={r.key}>
                {showHeader && (
                  <div className="flex items-center justify-between px-3 pb-1 pt-2.5 first:pt-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-subtle">{tr(r.group)}</span>
                    {r.group === "Recent" && (
                      <button type="button" onClick={clearRecentSearches} className="text-xs font-medium text-subtle hover:text-foreground hover:underline">
                        {tr("Clear")}
                      </button>
                    )}
                  </div>
                )}
                <div
                  role="option"
                  aria-selected={k === i}
                  onMouseMove={() => setI(k)}
                  onClick={() => pick(k)}
                  className={cn("flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 transition-colors", k === i && "bg-muted")}
                >
                  <r.icon className={cn("size-4 shrink-0", k === i ? "text-primary" : "text-subtle")} />
                  <span className="min-w-0 grow">
                    <span className="block truncate text-sm font-medium">{r.group === "Pages" ? tr(r.title) : r.title}</span>
                    <span className="block truncate text-xs text-subtle">{r.note}</span>
                  </span>
                  {k === i && <CornerDownLeft className="size-4 text-subtle max-md:hidden" />}
                </div>
              </div>
            );
          })}
          {!rows.length && (
            <p className="px-3 py-8 text-center text-sm text-subtle">
              {hot.isFetching ? tr("Searching detections...") : tr("No matching country, hotspot ID, or page. Try coordinates like -2.5, 113.9.")}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
