import * as React from "react";
import { cn } from "@/lib/utils";

const VARIANTS = {
  default: "bg-accent text-accent-foreground hover:brightness-105",
  secondary: "key",
  ghost: "text-muted-foreground hover:bg-key hover:text-foreground",
  destructive: "bg-destructive/12 text-destructive hover:bg-destructive/20",
};

const SIZES = {
  default: "h-11 px-5",
  sm: "h-9 rounded-xl px-3 text-[13px]",
  icon: "size-11",
};

export type ButtonProps = React.ComponentProps<"button"> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
};

export function Button({ className, variant = "default", size = "default", type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-2xl text-sm font-semibold transition-[transform,background-color,color,filter] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 [&_svg:not([class*='size-'])]:size-[18px] [&_svg]:shrink-0",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
}
