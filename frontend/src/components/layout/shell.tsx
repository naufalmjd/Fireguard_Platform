import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ChevronRight, LogIn, LogOut, Menu as MenuIcon, PanelLeftClose, PanelLeftOpen, RefreshCw } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { Logo } from "@/components/brand";
import { StructuralSkeleton } from "@/components/common";
import { Segmented } from "@/components/ui/controls";
import { ConfirmDialog, Dialog, DialogContent, Tip } from "@/components/ui/overlay";
import { cn, useMediaQuery } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/store/auth";
import { startLive } from "@/store/live";
import { useUi } from "@/store/ui";
import { GROUPS, MOBILE, NAV, useNav } from "./nav";
import { SearchDialog } from "./search";
import { SignIn } from "./sign-in";
import { TopBar } from "./top-bar";

function Sidebar() {
  const { collapsed, toggleSidebar } = useUi(), { pathname } = useLocation(), busy = useIsFetching() > 0, nav = useNav();
  const { t } = useT();
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <aside className={cn("rail sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-white/[0.07] bg-rail text-rail-foreground transition-[width] duration-200 md:flex short:!hidden", collapsed ? "w-[68px]" : "w-[68px] lg:w-[236px]")}>
      <Link to="/" aria-label="FireGuard, open the overview" className="flex h-[74px] shrink-0 items-center px-[18px] text-white lg:px-5">
        <Logo short busy={busy} className={cn("h-10 shrink-0", !collapsed && "lg:hidden")} />
        <Logo busy={busy} className={cn("hidden h-[46px] shrink-0", !collapsed && "lg:inline-flex")} />
      </Link>
      <nav aria-label="Main" className="scroll-slim flex grow flex-col gap-0.5 overflow-y-auto px-3 py-2">
        {GROUPS.map((g) => {
          const items = nav.filter((n) => n.group === g);
          if (!items.length) return null;
          return (
            <div key={g} role="group" aria-label={t(g)} className="grid gap-0.5 pb-3">
              <p aria-hidden className={cn("hidden px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-rail-muted", !collapsed && "lg:block")}>{t(g)}</p>
              {items.map(({ to, label, icon: I }) => (
                <Tip key={to} text={t(label)} side="right" disabled={!collapsed && isDesktop}>
                  <NavLink to={to} end={to === "/"} aria-label={t(label)} className={cn("relative flex h-10 shrink-0 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors hover:text-white", pathname === to && "font-semibold text-white")}>
                    {({ isActive }) => (<>
                      {isActive && <motion.span layoutId="rail" transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }} className="absolute inset-0 rounded-md bg-rail-active before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-[#3cc7c9]" />}
                      <I className={cn("relative size-[18px] shrink-0", isActive && "text-[#3cc7c9]")} />
                      <span className={cn("relative hidden truncate", !collapsed && "lg:inline")}>{t(label)}</span>
                    </>)}
                  </NavLink>
                </Tip>
              ))}
            </div>
          );
        })}
      </nav>
      <button type="button" onClick={toggleSidebar} aria-label={collapsed ? t("Expand sidebar") : t("Collapse sidebar")} className="m-3 hidden h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors hover:bg-rail-active hover:text-white lg:flex">
        <Toggle className="size-[18px] shrink-0" />{!collapsed && t("Collapse")}
      </button>
    </aside>
  );
}

function MobileNav() {
  const [open, setOpen] = useState(false), [confirmOut, setConfirmOut] = useState(false);
  const { pathname } = useLocation(), { user, setDialog, signOut, accounts } = useAuth(), { theme, setTheme } = useUi();
  const { t, lang, setLang } = useT();
  const client = useQueryClient(), fetching = useIsFetching() > 0;
  useEffect(() => setOpen(false), [pathname]);
  const allNav = useNav(), more = allNav.filter((n) => !MOBILE.includes(n.to)), inMore = more.some((n) => n.to === pathname);
  const cell = "relative flex h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors [&_svg]:size-5";
  const here = "font-semibold text-info-text before:absolute before:inset-x-5 before:top-0 before:h-[3px] before:rounded-full before:bg-ring short:before:inset-x-auto short:before:inset-y-2 short:before:left-0 short:before:h-auto short:before:w-[3px]";
  return (
    <>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-surface pb-[env(safe-area-inset-bottom)] md:hidden short:!inset-y-0 short:!right-auto short:!grid short:w-[calc(70px+env(safe-area-inset-left))] short:!grid-cols-1 short:content-evenly short:border-r short:border-t-0 short:pb-0 short:pl-[env(safe-area-inset-left)]">
        {MOBILE.map((to) => {
          const n = NAV.find((x) => x.to === to)!;
          return <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => cn(cell, isActive ? here : "text-subtle hover:text-foreground")}><n.icon />{t(n.short ?? n.label)}</NavLink>;
        })}
        <button type="button" onClick={() => setOpen(true)} className={cn(cell, inMore ? here : "text-subtle hover:text-foreground")}><MenuIcon />{t("More")}</button>
      </nav>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={t("All sections")} side="bottom">
          <div className="grid gap-4 short:grid-cols-2">
            {GROUPS.map((g) => {
              const items = more.filter((n) => n.group === g);
              if (!items.length) return null;
              return (
                <div key={g} className="grid content-start gap-1">
                  <p className="px-3 text-xs font-semibold uppercase tracking-wider text-subtle">{t(g)}</p>
                  {items.map((n) => (
                    <NavLink key={n.to} to={n.to} className={({ isActive }) => cn("flex h-11 items-center justify-between rounded-md px-3 text-sm font-medium transition-colors", isActive ? "bg-accent text-accent-foreground" : "hover:bg-muted")}>
                      <span className="flex items-center gap-3"><n.icon className="size-4.5 text-subtle" />{t(n.label)}</span>
                      <ChevronRight className="size-4 text-subtle" />
                    </NavLink>
                  ))}
                </div>
              );
            })}
            <div className="grid gap-2 border-t pt-3 short:col-span-2">
              <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 px-3 text-sm font-medium">
                <span>{t("Language")}</span>
                <Segmented label={t("Language")} value={lang} onChange={setLang} options={[{ value: "en", label: "EN" }, { value: "id", label: "ID" }]} />
              </div>
              <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 px-3 text-sm font-medium">
                <span>{t("Theme")}</span>
                <Segmented label={t("Theme")} value={theme} onChange={setTheme} options={[{ value: "dark", label: t("Dark") }, { value: "light", label: t("Light") }, { value: "system", label: t("Device") }]} />
              </div>
              <button
                type="button"
                onClick={() => { client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "boundaries" }); setOpen(false); }}
                className="flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium hover:bg-muted sm:hidden"
              >
                <RefreshCw className={cn("size-4.5 text-subtle", fetching && "animate-spin")} />{t("Reload all live data")}
              </button>
              {accounts && (
                <button
                  type="button"
                  onClick={() => {
                    if (user) setConfirmOut(true);
                    else { setOpen(false); setDialog(true); }
                  }}
                  className={cn("flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium hover:bg-muted", user && "text-danger-text")}
                >
                  {user ? <LogOut className="size-4.5" /> : <LogIn className="size-4.5" />}
                  {user ? `${t("Sign out")} (${user.email})` : t("Sign in")}
                </button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmOut}
        onOpenChange={setConfirmOut}
        title={t("Sign out of FireGuard?")}
        description={user ? `${user.email}` : ""}
        confirmLabel={t("Sign out")}
        danger
        onConfirm={() => { setConfirmOut(false); setOpen(false); signOut(); }}
      />
    </>
  );
}

export function Shell() {
  const client = useQueryClient(), { pathname } = useLocation(), init = useAuth((s) => s.init);
  const { t, lang } = useT();
  useEffect(() => { startLive(client); init(); }, [client, init]);
  useEffect(() => {
    document.getElementById("main")?.scrollTo(0, 0);
    scrollTo(0, 0);
    document.title = `${t(NAV.find((n) => n.to === pathname)?.label ?? "Page not found")} — FireGuard Intelligence`;
  }, [pathname, lang]); // eslint-disable-line
  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only z-50 rounded-md bg-raised px-4 py-2 font-medium shadow-md focus:not-sr-only focus:fixed focus:left-3 focus:top-3">{t("Skip to content")}</a>
      <Sidebar />
      <div className="flex min-w-0 grow flex-col short:pl-[calc(70px+env(safe-area-inset-left))]">
        <TopBar />
        <main id="main" className="mx-auto w-full max-w-[1720px] grow px-4 pb-24 pt-4 md:px-6 md:pb-10 md:pt-3 short:px-3 short:pb-4 short:pt-2">
          <Suspense fallback={<div className="grid gap-4"><StructuralSkeleton kind="kpi" /><StructuralSkeleton kind="panel" height={440} /></div>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <MobileNav /><SearchDialog /><SignIn />
    </div>
  );
}
