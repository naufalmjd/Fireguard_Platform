import { Bell, CalendarRange, CircleCheck, CircleDashed, CircleUser, CloudOff, Monitor, Moon, RefreshCw, Search, Sun, TriangleAlert, Volume2, VolumeX, X } from "lucide-react";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Logo } from "@/components/brand";
import { Status } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/controls";
import { Input, Label } from "@/components/ui/input";
import { ConfirmDialog, Menu, MenuContent, MenuItem, MenuLabel, MenuLine, MenuRadio, MenuTrigger, Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlay";
import { useLogs, useOverview, useServices } from "@/hooks/queries";
import { day, stamp } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { playAlertChime, type SoundMode } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { useLive } from "@/store/live";
import { useUi, type Theme } from "@/store/ui";
import { NAV } from "./nav";

function DateRange() {
  const { range, setRange } = useUi(), [open, setOpen] = useState(false), latest = useOverview().data?.latest_detection?.slice(0, 10);
  const { t } = useT();
  const back = (y: number) => { const d = new Date(latest ?? Date.now()); d.setUTCFullYear(d.getUTCFullYear() - y); return d.toISOString().slice(0, 10); };
  const active = Boolean(range.from || range.to);
  const text = active ? `${range.from ? day(range.from) : "Start"} - ${range.to ? day(range.to) : "today"}` : t("All dates");
  return (
    <div className="inline-flex items-center">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            aria-label={`${t("Global date filter")}: ${text}${active ? " (filter active)" : ""}`}
            className={cn("relative", active && "border-primary/65 bg-select/70 text-select-foreground hover:bg-select")}
          >
            <CalendarRange />
            <span className="max-xl:hidden">{text}</span>
            {active && <span className="xl:hidden text-xs font-semibold max-sm:hidden">{t("Filtered")}</span>}
            {active && <span aria-hidden className="size-2 rounded-full bg-primary xl:hidden sm:hidden" />}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(92vw,340px)]">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">{t("Global date filter")}</p>
            {active && (
              <button type="button" onClick={() => { setRange(null, null); setOpen(false); }} className="inline-flex items-center gap-1 text-xs font-semibold text-info-text hover:underline">
                <X className="size-3.5" />{t("Reset")}
              </button>
            )}
          </div>
          <p className="mb-3 mt-0.5 text-sm text-subtle">{t("Applies to detections and monthly history charts across every page.")}</p>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {([["All dates", null], ["12 months", 1], ["3 years", 3], ["5 years", 5]] as const).map(([l, y]) => (
              <Button key={l} size="sm" variant={!y && !active ? "default" : "outline"} onClick={() => { setRange(y ? back(y) : null, null); setOpen(false); }}>{t(l)}</Button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
            <div><Label htmlFor="d-from">{t("From")}</Label><Input id="d-from" type="date" min="2015-01-01" max={range.to ?? undefined} value={range.from ?? ""} onChange={(e) => setRange(e.target.value || null, range.to)} /></div>
            <div><Label htmlFor="d-to">{t("To")}</Label><Input id="d-to" type="date" min={range.from ?? "2015-01-01"} value={range.to ?? ""} onChange={(e) => setRange(range.from, e.target.value || null)} /></div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function Connection() {
  const s = useServices(), live = useLive(), o = useOverview(), db = s.data?.services.find((x) => x.code === "database")?.status;
  const { t } = useT();
  const api = s.isError ? "offline" : s.data ? "online" : "unknown", all = api === "online" && db === "online";
  const Sign = s.isError ? CloudOff : !s.data ? CircleDashed : all ? CircleCheck : TriangleAlert;
  const label = s.isError ? "Offline" : !s.data ? "Connecting" : all ? "System online" : "Degraded";
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Connection: ${t(label)}`}>
          <Sign className={s.isError ? "text-danger-text" : !s.data ? "text-subtle" : all ? "text-success-text" : "text-warning-text"} />
          <span className="max-lg:hidden">{t(label)}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent>
        <p className="font-semibold">{t("System telemetry")}</p>
        <dl className="mt-2 text-sm [&>div]:flex [&>div]:justify-between [&>div]:gap-4 [&>div]:border-b [&>div]:py-2 [&_dt]:text-subtle">
          <div><dt>API</dt><dd><Status value={api} /></dd></div>
          <div><dt>Database</dt><dd><Status value={api === "online" ? (db ?? "unknown") : "unknown"} /></dd></div>
          <div><dt>{t("Live channel")}</dt><dd><Status value={live.status === "open" ? "online" : live.status === "connecting" ? "unknown" : "offline"} /></dd></div>
          <div><dt>{t("Latest detection")}</dt><dd className="code text-right">{stamp(o.data?.latest_detection)}</dd></div>
          <div><dt>{t("Last data update")}</dt><dd className="code text-right">{stamp(o.data?.last_update)}</dd></div>
        </dl>
        <Link to="/system" className="mt-3 inline-block text-sm font-medium text-info-text underline underline-offset-4">{t("Open system monitoring")}</Link>
      </PopoverContent>
    </Popover>
  );
}

function Sync() {
  const c = useQueryClient(), n = useIsFetching(), { t } = useT();
  return (
    <Button variant="ghost" size="iconSm" aria-label={n ? t("Loading data") : t("Reload data")} title={n ? t("Loading data") : t("Reload data")} onClick={() => c.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "boundaries" })}>
      <RefreshCw className={cn(n > 0 && "animate-spin")} />
    </Button>
  );
}

function Notifications() {
  const q = useLogs(null, null, 30), { seenLog, markSeen, soundAlerts, setSoundAlerts } = useUi(), items = q.data?.items ?? [], fresh = items.filter((x) => x.id > seenLog).length;
  const { t } = useT();
  const changeSound = (mode: SoundMode) => {
    setSoundAlerts(mode);
    if (mode !== "off") playAlertChime(mode === "errors" ? "error" : "event", true);
  };
  return (
    <Popover onOpenChange={(o) => { if (!o && items[0]) markSeen(items[0].id); }}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="iconSm" className="relative" aria-label={`${t("System events")}, ${fresh}`}>
          <Bell />
          {fresh > 0 && <span className="num absolute -right-0.5 -top-0.5 min-w-[18px] rounded-sm bg-primary px-1 text-center text-[11px] font-bold leading-[18px] text-primary-foreground">{fresh > 9 ? "9+" : fresh}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(94vw,390px)] p-0">
        <div className="flex items-center justify-between gap-2 px-4 pb-2.5 pt-3.5">
          <p className="font-semibold">{t("System events")}</p>
          <span className="text-xs text-subtle">{items.length ? `${items.length}` : ""}</span>
        </div>
        <ul className="scroll-slim max-h-[44dvh] overflow-y-auto">
          {items.map((x) => (
            <li key={x.id} className={cn("border-t px-4 py-2.5 text-sm", x.id > seenLog && "bg-accent/50")}>
              <p className="break-words leading-snug">{x.event}</p>
              <p className="mt-1 flex items-center justify-between gap-2 text-xs text-subtle">
                <span className={cn("font-semibold uppercase tracking-wide", x.severity === "error" ? "text-danger-text" : x.severity === "warning" ? "text-warning-text" : "text-info-text")}>{x.severity}</span>
                <span className="code">{stamp(x.timestamp)}</span>
              </p>
            </li>
          ))}
          {!items.length && <li className="border-t px-4 py-6 text-center text-sm text-subtle">{q.isError ? t("Events could not be loaded.") : t("No events yet.")}</li>}
        </ul>
        <div className="flex items-center justify-between gap-2 border-t bg-muted/35 px-4 py-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-subtle">
            {soundAlerts === "off" ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5 text-info-text" />}
            {t("Audio chime")}
          </span>
          <Segmented
            label={t("Operational audio alerts")}
            value={soundAlerts}
            onChange={changeSound}
            options={[
              { value: "off", label: t("Muted") },
              { value: "errors", label: t("Errors") },
              { value: "all", label: t("All live") },
            ]}
            className="p-0.5 [&_button]:h-7 [&_button]:px-2 [&_button]:text-xs"
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Profile() {
  const { user, setDialog, signOut, accounts } = useAuth(), go = useNavigate(), [confirmOut, setConfirmOut] = useState(false);
  const { t } = useT();
  if (!accounts) return null;
  if (!user) return <Button size="sm" className="max-md:hidden" onClick={() => setDialog(true)}>{t("Sign in")}</Button>;
  return (
    <>
      <Menu>
        <MenuTrigger asChild><Button variant="ghost" size="iconSm" aria-label={t("Account")} className="max-md:hidden"><CircleUser className="!size-5" /></Button></MenuTrigger>
        <MenuContent>
          <MenuLabel className="normal-case tracking-normal"><span className="block text-sm font-semibold text-foreground">{user.full_name || user.email}</span><span className="text-xs text-subtle">{user.role[0].toUpperCase() + user.role.slice(1)}</span></MenuLabel>
          <MenuLine />
          <MenuItem onSelect={() => go("/settings")}>{t("Settings")}</MenuItem>
          <MenuItem onSelect={() => setConfirmOut(true)} className="text-danger-text">{t("Sign out")}</MenuItem>
        </MenuContent>
      </Menu>
      <ConfirmDialog
        open={confirmOut}
        onOpenChange={setConfirmOut}
        title={t("Sign out of FireGuard?")}
        description={`${user.email}`}
        confirmLabel={t("Sign out")}
        danger
        onConfirm={() => { setConfirmOut(false); signOut(); }}
      />
    </>
  );
}

export function TopBar() {
  const { pathname } = useLocation(), { theme, dark, setTheme, setSearch } = useUi(), here = NAV.find((n) => n.to === pathname);
  const { t, lang, setLang } = useT();
  return (
    <div className="sticky top-0 z-20 flex h-14 items-center gap-1.5 border-b border-border/60 bg-background px-4 pointer-coarse:gap-1 md:h-15 md:px-6 short:h-12 short:px-3">
      <Logo short className="hidden h-8 shrink-0 short:inline-flex" />
      <Link to="/" aria-label="FireGuard" className="reach mr-auto md:hidden short:hidden"><Logo className="h-8 min-[400px]:h-9" /></Link>
      <p className="ml-1 mr-auto hidden truncate font-heading text-base font-bold short:block">{t(here?.label ?? "Page not found")}</p>
      <button type="button" onClick={() => setSearch(true)} className="mr-auto hidden h-9.5 w-full min-w-0 max-w-[380px] items-center gap-2.5 rounded-md border border-border/80 bg-control/75 px-3 text-sm text-subtle transition-colors hover:border-input hover:text-foreground pointer-coarse:h-11 md:flex short:hidden">
        <Search className="size-4 shrink-0" />
        <span className="truncate">{t("Search country, hotspot ID or coordinates")}</span>
        <kbd className="code ml-auto shrink-0 rounded-sm border bg-surface px-1.5 py-0.5 text-[11px] max-lg:hidden">Ctrl K</kbd>
      </button>
      <Button variant="ghost" size="iconSm" className="md:hidden short:flex" aria-label={t("Search detections")} onClick={() => setSearch(true)}><Search /></Button>
      <Button
        variant="outline"
        size="sm"
        aria-label={`${t("Language")}: ${lang.toUpperCase()}`}
        title={t("Language")}
        onClick={() => setLang(lang === "en" ? "id" : "en")}
        className="px-2.5 font-mono text-xs font-bold tracking-wider"
      >
        {lang.toUpperCase()}
      </Button>
      <DateRange /><Connection />
      <span aria-hidden className="mx-0.5 h-5 w-px bg-border max-md:hidden short:hidden" />
      <span className="max-[379px]:hidden"><Sync /></span>
      <Notifications />
      <Menu>
        <MenuTrigger asChild><Button variant="ghost" size="iconSm" aria-label={t("Theme")} className="max-[479px]:hidden">{dark ? <Moon /> : <Sun />}</Button></MenuTrigger>
        <MenuContent><MenuRadio value={theme} onValueChange={(v) => setTheme(v as Theme)} options={[{ value: "light", label: t("Light"), icon: <Sun /> }, { value: "dark", label: t("Dark"), icon: <Moon /> }, { value: "system", label: t("Match device"), icon: <Monitor /> }]} /></MenuContent>
      </Menu>
      <Profile />
    </div>
  );
}
