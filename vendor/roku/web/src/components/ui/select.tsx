import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type Option = { value: string; label: string; group?: string };

/** The platform's own select: phones show their native picker wheel. */
export function Select({
  value,
  onValueChange,
  options,
  placeholder,
  className,
  label,
}: {
  value: string;
  onValueChange: (v: string) => void;
  options: Option[];
  placeholder?: string;
  className?: string;
  label: string;
}) {
  const groups = new Map<string, Option[]>();
  for (const o of options) groups.set(o.group ?? "", [...(groups.get(o.group ?? "") ?? []), o]);

  return (
    <div className={cn("relative", className)}>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        className="h-11 w-full appearance-none truncate rounded-2xl bg-key pl-4 pr-9 text-base text-foreground sm:text-sm"
      >
        {!value && <option value="">{placeholder}</option>}
        {[...groups].map(([group, items]) => {
          const list = items.map((o) => <option key={o.value} value={o.value}>{o.label}</option>);
          return group ? <optgroup key={group} label={group}>{list}</optgroup> : list;
        })}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}
