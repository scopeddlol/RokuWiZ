import * as React from "react";
import { cn } from "@/lib/utils";

export function ModuleCard({
  title,
  action,
  className,
  children,
}: {
  title?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="surface" aria-label={title}>
      {title && (
        <header className="surface-head flex h-14 items-center justify-between gap-2 pl-5 pr-3">
          <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>
          {action}
        </header>
      )}
      <div className={cn("surface-body p-4", title && "pt-0", className)}>{children}</div>
    </section>
  );
}
