import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const Input = ({ className, ...p }: ComponentProps<"input">) => (
  <input className={cn("h-10 pointer-coarse:h-11 pointer-coarse:text-base w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm placeholder:text-subtle disabled:opacity-50 aria-invalid:border-danger", className)} {...p} />
);
export const Label = ({ className, ...p }: ComponentProps<"label">) => <label className={cn("mb-1.5 block text-sm font-medium", className)} {...p} />;
