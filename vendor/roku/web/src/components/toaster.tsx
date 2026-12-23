import { CircleAlert, CircleCheck, Sparkle, X } from "lucide-react";
import { dismiss, useToasts } from "@/lib/toast";
import { Button } from "./ui/button";

const ICON = { success: CircleCheck, error: CircleAlert, info: Sparkle };
const TONE = { success: "text-success", error: "text-destructive", info: "text-accent" };

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[70] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:left-auto lg:right-6 lg:top-auto lg:items-end lg:px-0"
    >
      {toasts.map((t) => {
        const Icon = ICON[t.tone];
        return (
          <div key={t.id} className="toast-in pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-[20px] bg-surface-solid py-2.5 pl-4 pr-2 shadow-[0_16px_48px_-12px_rgb(0_0_0/0.45)] ring-1 ring-border">
            <Icon className={`size-5 shrink-0 ${TONE[t.tone]}`} />
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-semibold">{t.title}</div>
              {t.description && <div className="break-words text-muted-foreground">{t.description}</div>}
            </div>
            {t.action && <Button size="sm" onClick={t.action.onClick}>{t.action.label}</Button>}
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-key">
              <X className="size-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
