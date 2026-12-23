import * as React from "react";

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
    <section aria-label={title}>
      {title && (
        <header className="mb-2 flex h-11 items-center justify-between gap-2">
          <h2 className="text-base font-medium">{title}</h2>
          {action}
        </header>
      )}
      <div className={className}>{children}</div>
    </section>
  );
}
