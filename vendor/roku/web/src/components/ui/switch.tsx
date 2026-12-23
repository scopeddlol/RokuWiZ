import { cn } from "@/lib/utils";

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={cn("flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors", checked ? "bg-accent" : "bg-muted-foreground/35")}
    >
      <span className={cn("size-6 rounded-full bg-surface-solid shadow-sm transition-transform", checked && "translate-x-5")} />
    </button>
  );
}
