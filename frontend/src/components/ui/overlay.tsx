import { HelpCircle, X } from "lucide-react";
import { Dialog as D, DropdownMenu as M, Popover as P, Tooltip as T } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const pop = "fg-pop z-50 float rounded-lg border bg-raised text-foreground";

/* Dialog and bottom or side sheet */
export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;
export function DialogContent({ title, description, side, className, children }: { title: string; description?: string; side?: "bottom" | "left" | "right"; className?: string; children: ReactNode }) {
  const place = {
    bottom: "fg-sheet-bottom inset-x-0 bottom-0 max-h-[85dvh] rounded-t-xl border-t pb-[env(safe-area-inset-bottom)]",
    left: "fg-sheet-left inset-y-0 left-0 w-[min(88vw,320px)] border-r",
    right: "fg-sheet-right inset-y-0 right-0 w-[min(94vw,440px)] border-l",
  };
  return (
    <D.Portal>
      <D.Overlay className="fg-overlay fixed inset-0 z-40 bg-[var(--overlay-backdrop)] backdrop-blur-[1.5px]" />
      <D.Content
        {...(description ? {} : { "aria-describedby": undefined })}
        className={cn(
          "fixed z-50 flex float flex-col overflow-y-auto bg-raised text-foreground scroll-slim outline-none",
          side ? place[side] : "fg-modal left-1/2 top-1/2 max-h-[88dvh] w-[min(94vw,480px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border",
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-5">
          <div><D.Title className="font-heading text-lg font-bold">{title}</D.Title>{description && <D.Description className="mt-1 text-sm text-subtle">{description}</D.Description>}</div>
          <D.Close className="reach -mr-2 -mt-1 grid size-9 shrink-0 place-items-center rounded-md text-subtle transition-colors hover:bg-muted hover:text-foreground" aria-label="Close"><X className="size-4" /></D.Close>
        </div>
        <div className="px-5 pb-5 pt-4">{children}</div>
      </D.Content>
    </D.Portal>
  );
}

/** Confirmation dialog for destructive or system-wide mutations. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  danger,
  busy,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} description={description} className="w-[min(92vw,420px)]">
        <div className="mt-2 flex justify-end gap-2.5">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button variant={danger ? "danger" : "default"} onClick={onConfirm} disabled={busy}>{confirmLabel}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export const TooltipProvider = T.Provider;
export function Tip({ text, side = "top", children, disabled }: { text: ReactNode; side?: "top" | "right" | "bottom" | "left"; children: ReactNode; disabled?: boolean }) {
  if (disabled) return children;
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal><T.Content side={side} sideOffset={6} collisionPadding={8} className={cn(pop, "max-w-[290px] px-3 py-2 text-sm leading-snug")}>{text}</T.Content></T.Portal>
    </T.Root>
  );
}

/** Inline scientific & domain metric glossary helper. */
export function TermTip({ term, explanation, className }: { term: ReactNode; explanation: ReactNode; className?: string }) {
  return (
    <Tip text={explanation}>
      <button
        type="button"
        className={cn("inline-flex items-center gap-1 border-b border-dotted border-subtle/60 text-left font-inherit hover:border-foreground", className)}
      >
        <span>{term}</span>
        <HelpCircle className="size-3.5 shrink-0 text-subtle" aria-hidden />
      </button>
    </Tip>
  );
}

export const Menu = M.Root;
export const MenuTrigger = M.Trigger;
export const MenuContent = ({ className, ...p }: ComponentProps<typeof M.Content>) => <M.Portal><M.Content sideOffset={6} collisionPadding={8} align="end" className={cn(pop, "min-w-44 p-1", className)} {...p} /></M.Portal>;
const item = "flex cursor-pointer select-none items-center gap-2.5 rounded-sm px-2.5 py-2 pointer-coarse:py-3 text-sm outline-none transition-colors data-[highlighted]:bg-muted data-[disabled]:opacity-50 [&_svg]:size-4";
export const MenuItem = ({ className, ...p }: ComponentProps<typeof M.Item>) => <M.Item className={cn(item, className)} {...p} />;
export function MenuCheck({ children, ...p }: ComponentProps<typeof M.CheckboxItem>) {
  return <M.CheckboxItem className={cn(item, "relative pl-8")} onSelect={(e) => e.preventDefault()} {...p}><M.ItemIndicator className="absolute left-2.5 text-primary">✓</M.ItemIndicator>{children}</M.CheckboxItem>;
}
export function MenuRadio({ value, onValueChange, options }: { value: string; onValueChange: (v: string) => void; options: { value: string; label: string; icon?: ReactNode }[] }) {
  return <M.RadioGroup value={value} onValueChange={onValueChange}>{options.map((o) => <M.RadioItem key={o.value} value={o.value} className={cn(item, "justify-between")}><span className="flex items-center gap-2.5">{o.icon}{o.label}</span><M.ItemIndicator className="text-primary">✓</M.ItemIndicator></M.RadioItem>)}</M.RadioGroup>;
}
export const MenuLabel = ({ className, ...p }: ComponentProps<typeof M.Label>) => <M.Label className={cn("px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-subtle", className)} {...p} />;
export const MenuLine = () => <M.Separator className="my-1 h-px bg-border" />;

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export const PopoverContent = ({ className, ...p }: ComponentProps<typeof P.Content>) => <P.Portal><P.Content sideOffset={6} collisionPadding={8} align="end" className={cn(pop, "w-80 p-4", className)} {...p} /></P.Portal>;
