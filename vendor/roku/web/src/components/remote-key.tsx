import * as React from "react";
import { isSending, useCommand } from "@/lib/api";
import { cn } from "@/lib/utils";

const HOLD_MS = 380;
const REPEAT_MS = 130;

/**
 * Sends on touch-down instead of on release, and repeats while held.
 * For keys that are safe to press by accident: arrows, OK and volume.
 */
export function useHoldKey(ecpKey: string) {
  const cmd = useCommand();
  const timer = React.useRef(0);
  const [held, setHeld] = React.useState(false);

  const stop = React.useCallback(() => {
    clearTimeout(timer.current);
    setHeld(false);
  }, []);
  React.useEffect(() => stop, [stop]);

  return {
    "data-held": held || undefined,
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      setHeld(true);
      cmd.key(ecpKey);
      if (ecpKey === "Select") return;
      const repeat = () => {
        // Never queue behind a slow TV, or it would keep moving after release.
        if (!isSending()) cmd.key(ecpKey);
        timer.current = window.setTimeout(repeat, REPEAT_MS);
      };
      timer.current = window.setTimeout(repeat, HOLD_MS);
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onPointerLeave: stop,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    // Keyboards and screen readers click without a pointer (detail is 0).
    onClick: (e: React.MouseEvent) => {
      if (e.detail === 0) cmd.key(ecpKey);
    },
  };
}

type Props = React.ComponentProps<"button"> & { ecpKey: string; label: string; tone?: "default" | "primary" | "danger" };

const base = "flex h-14 items-center justify-center gap-2 rounded-[18px] text-sm font-semibold [&_svg]:size-[22px]";

export function RemoteKey({ ecpKey, label, tone = "default", className, children, ...rest }: Props) {
  const cmd = useCommand();
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => cmd.key(ecpKey)}
      className={cn(
        base,
        "key",
        tone === "primary" && "bg-accent text-accent-foreground hover:bg-accent",
        tone === "danger" && "text-destructive",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function HoldKey({ ecpKey, label, className, children }: Omit<Props, "tone">) {
  const hold = useHoldKey(ecpKey);
  return (
    <button type="button" aria-label={label} title={label} {...hold} className={cn(base, "key touch-none", className)}>
      {children}
    </button>
  );
}
