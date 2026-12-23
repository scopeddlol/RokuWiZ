import * as React from "react";
import { cn } from "@/lib/utils";

/** Segmented control. The highlight slides with a transform only. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  label: string;
  className?: string;
}) {
  const index = options.findIndex((o) => o.value === value);
  return (
    <div role="group" aria-label={label} className={cn("relative grid auto-cols-fr grid-flow-col rounded-2xl bg-key p-1", className)}>
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 rounded-xl bg-accent transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "relative flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors",
            o.value === value ? "text-accent-foreground" : "text-muted-foreground",
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}
