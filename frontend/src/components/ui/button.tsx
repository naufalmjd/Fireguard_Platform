import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const styles = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-[transform,colors,filter,box-shadow] duration-100 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary font-semibold text-primary-foreground hover:brightness-110 active:brightness-95",
        outline: "border border-border bg-control/80 hover:border-input hover:bg-muted active:bg-border/60",
        ghost: "hover:bg-muted active:bg-border/50",
        danger: "bg-danger font-semibold text-danger-foreground hover:brightness-110 active:brightness-95",
      },
      size: {
        default: "h-10 px-4 pointer-coarse:h-11",
        sm: "h-9 px-3 pointer-coarse:h-11 pointer-coarse:min-w-11",
        icon: "size-10 pointer-coarse:size-11",
        iconSm: "size-9 pointer-coarse:size-11",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export function Button({ className, variant, size, asChild, ...p }: ComponentProps<"button"> & VariantProps<typeof styles> & { asChild?: boolean }) {
  const C = asChild ? Slot.Root : "button";
  return <C type={asChild ? undefined : "button"} className={cn(styles({ variant, size }), className)} {...p} />;
}
