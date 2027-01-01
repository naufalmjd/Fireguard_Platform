import { AlertTriangle, Inbox, Info, Lock, RotateCw, WifiOff } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { RISK } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAuth } from "@/store/auth";

export function PageHeader({ title, description, children }: { title: string; description: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 short:mb-2.5 short:justify-end short:gap-y-2">
      <div className="min-w-0">
        <h1 className="text-[22px] font-extrabold tracking-tight md:text-[28px] short:sr-only">{title}</h1>
        <p className="mt-1 max-w-[72ch] text-sm text-subtle md:text-[15px] short:sr-only">{description}</p>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 max-md:w-full">{children}</div>}
    </header>
  );
}

export function Panel({
  title,
  note,
  action,
  children,
  className,
  flush,
  hero,
}: {
  title?: ReactNode;
  note?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
  hero?: boolean;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-xl", hero ? "plate-hero" : "plate", className)}>
      {title && (
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 pt-4 md:px-5">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] md:text-base">{title}</h2>
            {note && <p className="mt-0.5 text-sm text-subtle">{note}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={cn("min-w-0 grow", flush ? "" : "p-4 md:px-5", title && !flush && "pt-3")}>{children}</div>
    </section>
  );
}

export const Skeleton = ({ className, ...p }: ComponentProps<"div">) => <div className={cn("animate-pulse rounded-md bg-muted/80", className)} {...p} />;

export type SkeletonKind = "panel" | "table" | "chart" | "kpi";
export function StructuralSkeleton({ kind = "panel", height = 240 }: { kind?: SkeletonKind; height?: number }) {
  if (kind === "table") {
    return (
      <div role="status" aria-label="Loading table" className="grid gap-2.5 p-4 md:px-5" style={{ minHeight: Math.min(height, 360) }}>
        <div className="grid grid-cols-4 gap-3 border-b pb-2.5"><Skeleton className="h-3.5 w-20" /><Skeleton className="h-3.5 w-24" /><Skeleton className="h-3.5 w-16 justify-self-end" /><Skeleton className="h-3.5 w-16 justify-self-end" /></div>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="grid grid-cols-4 items-center gap-3 py-1.5">
            <Skeleton className="h-4 w-28" /><Skeleton className="h-4 w-20" /><Skeleton className="h-4 w-14 justify-self-end" /><Skeleton className="h-4 w-16 justify-self-end" />
          </div>
        ))}
      </div>
    );
  }
  if (kind === "chart") {
    return (
      <div role="status" aria-label="Loading chart" className="flex flex-col justify-between gap-3 pt-2" style={{ height }}>
        <div className="flex gap-3"><Skeleton className="h-3 w-24" /><Skeleton className="h-3 w-20" /></div>
        <div className="flex grow items-end gap-2 border-b border-l px-3 pb-2 pt-4">
          {[42, 68, 54, 86, 61, 75, 49, 91, 64, 58].map((h, i) => <Skeleton key={i} className="grow rounded-t-sm rounded-b-none" style={{ height: `${h}%` }} />)}
        </div>
      </div>
    );
  }
  if (kind === "kpi") {
    return (
      <div role="status" aria-label="Loading indicators" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="plate grid gap-3 rounded-xl p-4">
            <Skeleton className="h-3.5 w-28" /><Skeleton className="h-8 w-24" /><Skeleton className="h-3.5 w-32" /><Skeleton className="h-7 w-full" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div role="status" aria-label="Loading" style={{ height }} className="flex flex-col gap-3 rounded-md p-1">
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="grow w-full" />
    </div>
  );
}

export function Empty({ title, children, icon, className }: { title: string; children?: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <div className={cn("grid place-items-center px-6 py-10 text-center", className)}>
      <div className="max-w-[46ch]">
        <div className="mx-auto mb-3 grid size-10 place-items-center rounded-lg bg-muted text-subtle [&_svg]:size-5">{icon ?? <Inbox />}</div>
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-1 text-sm text-subtle">{children}</div>}
      </div>
    </div>
  );
}

function classifyError(err: Error): { title: string; detail: string; offline: boolean } {
  if (err instanceof TypeError || /network|failed to fetch|load failed/i.test(err.message)) {
    return { title: "Server or network unreachable", detail: "Check your internet connection or verify that the FireGuard API server is running.", offline: true };
  }
  if (err instanceof ApiError && err.status >= 500) {
    return { title: "The server encountered an error", detail: err.message || "Try reloading this section in a moment.", offline: false };
  }
  return { title: "This data could not be loaded", detail: err.message, offline: false };
}

interface Q<T> { data?: T; error: Error | null; isPending: boolean; refetch: () => unknown }
/** Loading, error and empty states around one query. */
export function Load<T>({ q, height = 240, kind = "panel", children, empty }: { q: Q<T>; height?: number; kind?: SkeletonKind; children: (d: T) => ReactNode; empty?: (d: T) => ReactNode | false }) {
  const { t } = useT();
  if (q.data !== undefined) { const e = empty?.(q.data); return <>{e || children(q.data)}</>; }
  if (q.error) {
    const info = classifyError(q.error);
    return (
      <Empty title={t(info.title)} icon={info.offline ? <WifiOff /> : <AlertTriangle />}>
        {t(info.detail)}
        <div className="mt-3"><Button size="sm" variant="outline" onClick={() => q.refetch()}><RotateCw />{t("Try again")}</Button></div>
      </Empty>
    );
  }
  return <StructuralSkeleton kind={kind} height={height} />;
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "primary" | "fire" | "success" | "warning" | "danger";
  className?: string;
}) {
  const tones = {
    neutral: "bg-muted text-subtle border-border",
    primary: "bg-select text-select-foreground border-[var(--select-line)]/35",
    fire: "bg-[color-mix(in_srgb,var(--fire)_15%,transparent)] text-fire-text border-[var(--fire)]/35",
    success: "bg-[color-mix(in_srgb,var(--ok)_15%,transparent)] text-success-text border-[var(--ok)]/35",
    warning: "bg-[color-mix(in_srgb,var(--warning)_16%,transparent)] text-warning-text border-[var(--warning)]/35",
    danger: "bg-[color-mix(in_srgb,var(--danger)_15%,transparent)] text-danger-text border-[var(--danger)]/35",
  };
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-semibold", tones[tone], className)}>
      {children}
    </span>
  );
}

export function Callout({
  children,
  tone = "info",
  className,
}: {
  children: ReactNode;
  tone?: "info" | "warning" | "danger";
  className?: string;
}) {
  const styles = {
    info: "border-l-info bg-surface text-foreground",
    warning: "border-l-warning bg-surface text-foreground",
    danger: "border-l-danger bg-surface text-danger-text",
  };
  const Icon = tone === "info" ? Info : AlertTriangle;
  return (
    <div role={tone === "danger" ? "alert" : "note"} className={cn("plate flex items-start gap-3 rounded-lg border-l-4 px-4 py-3 text-sm", styles[tone], className)}>
      <Icon className={cn("mt-0.5 size-4 shrink-0", tone === "info" ? "text-info-text" : tone === "warning" ? "text-warning-text" : "text-danger-text")} />
      <div className="min-w-0 leading-relaxed">{children}</div>
    </div>
  );
}

const TONE = ["bg-[var(--risk-0)]", "bg-[var(--risk-1)]", "bg-[var(--risk-2)]", "bg-[var(--risk-3)]"];
export const RiskDot = ({ level, className }: { level: number; className?: string }) => (
  <span className={cn("inline-block size-2.5 shrink-0 rounded-[3px] ring-1 ring-inset ring-black/15 dark:ring-white/15", TONE[level], className)} />
);
export const RiskRing = ({ level }: { level: number }) => <span className="inline-block size-3 shrink-0 rounded-full border-[2.5px]" style={{ borderColor: `var(--risk-${level})` }} />;
export function Risk({ level }: { level: number | null | undefined }) {
  const { t } = useT();
  if (level == null) return <span className="whitespace-nowrap text-subtle">{t("Not assessed")}</span>;
  return <span className="inline-flex items-center gap-2 whitespace-nowrap font-medium"><RiskDot level={level} />{t(RISK[level])}</span>;
}
export const RiskScale = ({ className }: { className?: string }) => {
  const { t } = useT();
  return (
    <div className={cn("flex flex-wrap gap-x-4 gap-y-1 text-sm", className)}>
      {RISK.map((r, i) => <span key={r} className="flex items-center gap-1.5"><RiskDot level={i} />{t(r)}</span>)}
    </div>
  );
};

const STATUS: Record<string, [string, string]> = {
  online: ["Online", "bg-ok"],
  running: ["Running", "bg-info"],
  waiting: ["Waiting", "bg-warning"],
  degraded: ["Degraded", "bg-warning"],
  offline: ["Offline", "bg-danger"],
  not_configured: ["Not configured", "bg-input"],
  not_checked: ["Not checked", "bg-input"],
  unknown: ["Not checked yet", "bg-input"],
  batch: ["Batch results", "bg-info"],
};
export function Status({ value }: { value: string }) {
  const { t } = useT();
  const [text, tone] = STATUS[value] ?? [value, "bg-input"];
  return <span className="inline-flex items-center gap-2 whitespace-nowrap font-medium"><span className={cn("size-2.5 rounded-full ring-1 ring-inset ring-black/10 dark:ring-white/15", tone)} />{t(text)}</span>;
}

export function Facts({ items, className }: { items: [ReactNode, ReactNode][]; className?: string }) {
  return (
    <dl className={cn("text-sm", className)}>
      {items.map(([k, v], i) => (
        <div key={i} className="flex items-baseline justify-between gap-4 border-b py-2 last:border-0">
          <dt className="shrink-0 text-xs font-medium uppercase tracking-wide text-subtle">{k}</dt>
          <dd className="min-w-0 break-words text-right font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Gate({ role, children }: { role: "analyst" | "admin"; children: ReactNode }) {
  const user = useAuth((s) => s.user), open = useAuth((s) => s.setDialog);
  const { t } = useT();
  const rank = { viewer: 0, analyst: 1, admin: 2 };
  if (user && rank[user.role] >= rank[role]) return children;
  return (
    <Empty title={user ? `This section needs the ${role} role` : t("Sign in to use this section")} icon={<Lock />}>
      {user ? t("Ask an administrator to change your role.") : <><p>It is available to {role === "admin" ? "administrators" : "analysts and administrators"}.</p><Button size="sm" className="mt-3" onClick={() => open(true)}>{t("Sign in")}</Button></>}
    </Empty>
  );
}

export const Th = ({ children, className }: { children?: ReactNode; className?: string }) => (
  <th scope="col" className={cn("whitespace-nowrap border-b bg-muted/35 px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-subtle first:pl-4 last:pr-4 md:first:pl-5 md:last:pr-5", className)}>
    {children}
  </th>
);
export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => (
  <td className={cn("border-b px-3 py-2.5 align-middle first:pl-4 last:pr-4 md:first:pl-5 md:last:pr-5", className)}>
    {children}
  </td>
);
export const Table = ({ head, children, className }: { head: ReactNode; children: ReactNode; className?: string }) => (
  <div className={cn("scroll-slim overflow-x-auto", className)}>
    <table className="num w-full border-collapse text-sm [&_tbody_tr:last-child_td]:border-0">
      <thead className="sticky top-0 z-10 bg-surface"><tr>{head}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);
