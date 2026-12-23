import * as React from "react";
import { cn } from "@/lib/utils";

/** 16px text: anything smaller makes iPhones zoom the page on focus. */
export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-11 w-full min-w-0 rounded-2xl bg-key px-4 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-accent",
        className,
      )}
      {...props}
    />
  );
}
