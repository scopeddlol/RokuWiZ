import { Settings2, SlidersVertical } from "lucide-react";
import { useStatus, type Status } from "@/lib/api";
import { useUI } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { shortName } from "@/modules/apps";
import { Button } from "./ui/button";

type Tone = "on" | "idle" | "bad";

/** A string, so the header re-renders only when its own words change. */
function describe(s: Status): `${Tone}|${string}` {
  const name = s.device?.name || "Roku TV";
  if (!s.configured) return "idle|No TV connected yet";
  if (!s.reachable) return "bad|TV not responding";
  if (s.device?.power !== "PowerOn") return `idle|${name} is off`;
  return `on|${name}, ${s.app?.id ? shortName(s.app.name || "") : "home screen"}`;
}

const DOT: Record<Tone, string> = { on: "bg-success", idle: "bg-muted-foreground/60", bad: "bg-destructive" };

export function Header() {
  const { data, isError } = useStatus(describe);
  const open = useUI((s) => s.open);
  const [tone, text] = isError ? ["bad" as Tone, "GoKu server not responding"] : data ? (data.split("|") as [Tone, string]) : ["idle" as Tone, "Connecting…"];

  return (
    <header className="pt-safe">
      {/* Keeps the phone's clock readable while the page scrolls under it. */}
      <div aria-hidden className="fixed inset-x-0 top-0 z-40 h-[env(safe-area-inset-top)] bg-background/85" />
      <div className="px-safe mx-auto flex h-[72px] max-w-7xl items-center gap-3">
        <img src="/icons/app.svg" alt="" width={40} height={40} className="size-10" />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="text-[19px] font-bold tracking-tight">GoKu</div>
          <div className="flex items-center gap-1.5 text-[13px] text-muted-foreground" role="status">
            <span className={cn("size-1.5 shrink-0 rounded-full", DOT[tone])} />
            <span className="truncate">{text}</span>
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={() => open("customize")} aria-label="Customize layout" title="Customize layout">
          <SlidersVertical className="size-5" />
        </Button>
        <Button variant="ghost" size="icon" onClick={() => open("settings")} aria-label="Settings" title="Settings">
          <Settings2 className="size-5" />
        </Button>
      </div>
    </header>
  );
}
