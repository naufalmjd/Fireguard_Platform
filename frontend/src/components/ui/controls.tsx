import { motion } from "framer-motion";
import { Ban, Check, ChevronDown } from "lucide-react";
import { Select as S, Slider as R, Switch as W } from "radix-ui";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const ALL = "__all";
/** Select with an optional entry that clears the value. */
export function Select({ value, onChange, options, all, label, className, disabled, id }: { value: string | null; onChange: (v: string | null) => void; options: { value: string; label: string }[]; all?: string; label: string; className?: string; disabled?: boolean; id?: string }) {
  const list = all ? [{ value: ALL, label: all }, ...options] : options;
  return (
    <S.Root value={value ?? (all ? ALL : "")} onValueChange={(v) => onChange(v === ALL ? null : v)} disabled={disabled}>
      <S.Trigger id={id} aria-label={label} className={cn("flex h-10 pointer-coarse:h-11 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-sm transition-colors hover:border-foreground/50 disabled:opacity-50", className)}>
        <span className="truncate"><S.Value placeholder={label} /></span><ChevronDown className="size-4 shrink-0 text-subtle" />
      </S.Trigger>
      <S.Portal>
        <S.Content position="popper" sideOffset={6} collisionPadding={8} className="fg-pop z-50 max-h-[min(360px,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden float rounded-lg border bg-raised">
          <S.Viewport className="p-1">
            {list.map((o) => (
              <S.Item key={o.value} value={o.value} className="relative flex cursor-pointer select-none items-center rounded-sm py-2 pointer-coarse:py-3 pl-8 pr-3 text-sm outline-none transition-colors data-[highlighted]:bg-muted">
                <S.ItemIndicator className="absolute left-2.5 text-primary"><Check className="size-4" /></S.ItemIndicator><S.ItemText>{o.label}</S.ItemText>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}

export const Switch = ({ checked, onChange, label, id, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; id?: string; disabled?: boolean }) => (
  <W.Root id={id} checked={checked} onCheckedChange={onChange} aria-label={label} disabled={disabled} className="reach h-6 w-10 shrink-0 rounded-full border border-input bg-muted transition-colors data-[state=checked]:border-primary data-[state=checked]:bg-primary disabled:opacity-50">
    <W.Thumb className="block size-4 translate-x-[3px] rounded-full bg-input transition-transform duration-150 data-[state=checked]:translate-x-[19px] data-[state=checked]:bg-primary-foreground" />
  </W.Root>
);

export const Slider = ({ value, onChange, min, max, step, labels, className }: { value: number[]; onChange: (v: number[]) => void; min: number; max: number; step: number; labels: string[]; className?: string }) => (
  <R.Root value={value} onValueChange={onChange} min={min} max={max} step={step} minStepsBetweenThumbs={1} className={cn("relative flex h-6 pointer-coarse:h-11 w-full touch-none select-none items-center", className)}>
    <R.Track className="relative h-1.5 grow rounded-full bg-muted"><R.Range className="absolute h-full rounded-full bg-primary/80" /></R.Track>
    {value.map((_, i) => <R.Thumb key={i} aria-label={labels[i]} className="reach block size-5 rounded-full border-2 border-primary bg-raised shadow-sm transition-transform hover:scale-110 focus-visible:scale-110" />)}
  </R.Root>
);

/** One choice out of a few, always visible, with smooth active pill indicator. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
  wrap,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; title?: string; off?: boolean }[];
  label: string;
  className?: string;
  wrap?: boolean;
}) {
  const pillId = useId();
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "relative inline-flex max-w-full rounded-md border border-border/70 bg-control p-[3px] scroll-slim",
        wrap ? "flex-wrap gap-1" : "overflow-x-auto",
        className,
      )}
    >
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            title={o.off ? "Not available. Select to see why." : o.title}
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative flex h-8 pointer-coarse:h-10 grow items-center justify-center gap-1.5 whitespace-nowrap rounded-[5px] px-3 text-sm font-medium transition-colors [&_svg]:size-4",
              active ? "text-select-foreground" : "text-subtle hover:text-foreground",
            )}
          >
            {active && (
              <motion.span
                layoutId={pillId}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0 rounded-[5px] bg-select shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--select-line)_45%,transparent)]"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {o.off && <Ban aria-hidden className="!size-3.5" />}
              {o.label}
              {o.off && <span className="sr-only">, not available</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function CheckRow({ checked, onChange, children, className }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex min-h-9 pointer-coarse:min-h-11 cursor-pointer items-center gap-2.5 text-sm transition-colors hover:text-foreground", className)}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 shrink-0 rounded accent-[var(--primary)]" />{children}
    </label>
  );
}
