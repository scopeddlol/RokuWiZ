import { Cable, HdmiPort, Plug, RadioTower } from "lucide-react";
import { ModuleCard } from "@/components/module-card";
import { useApps, useCommand, useConfigured, useStatus } from "@/lib/api";
import { brandFor } from "@/lib/brands";
import { useIsDark } from "@/lib/hooks";
import { cn } from "@/lib/utils";

function portLabel(id: string) {
  const hdmi = id.match(/hdmi(\d+)/i);
  if (hdmi) return `HDMI ${hdmi[1]}`;
  if (/dtv|tuner/i.test(id)) return "Antenna";
  if (/cvbs|av/i.test(id)) return "AV";
  return id.replace("tvinput.", "");
}

function PortIcon({ id, name }: { id: string; name: string }) {
  const dark = useIsDark();
  const brand = brandFor(name);
  if (brand) return <img src={dark ? brand.dark : brand.light} alt="" className="size-6 object-contain" />;
  if (/dtv|tuner/i.test(id)) return <RadioTower />;
  if (/hdmi/i.test(id)) return <HdmiPort />;
  if (/cvbs|av/i.test(id)) return <Cable />;
  return <Plug />;
}

export function Inputs() {
  const configured = useConfigured();
  const { data: activeId } = useStatus((s) => s.app?.id ?? null);
  const { data: apps } = useApps(configured);
  const cmd = useCommand();
  const inputs = (apps ?? []).filter((a) => a.type === "tvin");

  if (!inputs.length) return null;

  return (
    <ModuleCard title="Inputs">
      <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
        {inputs.map((input) => {
          const active = input.id === activeId;
          return (
            <button
              key={input.id}
              type="button"
              title={portLabel(input.id)}
              aria-pressed={active}
              onClick={() => cmd.launch(input.id)}
              className={cn("key flex min-w-0 items-center gap-3 h-14 rounded-2xl px-4 text-left", active && "ring-1 ring-accent")}
            >
              <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground [&_img]:size-6 [&_svg]:size-5">
                <PortIcon id={input.id} name={input.name} />
              </span>
              <span className="min-w-0 truncate text-sm font-medium">{input.name}</span>
            </button>
          );
        })}
      </div>
    </ModuleCard>
  );
}
