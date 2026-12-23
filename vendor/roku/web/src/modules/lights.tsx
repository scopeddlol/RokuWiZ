import { useQueryClient } from "@tanstack/react-query";
import { Lightbulb, SlidersHorizontal } from "lucide-react";
import { useRef } from "react";
import { ModuleCard } from "@/components/module-card";
import { Button } from "@/components/ui/button";
import { lampVars } from "@/lib/color";
import { useIsDesktop } from "@/lib/hooks";
import { changeLight, lightName, useLights, type Light } from "@/lib/lights";
import { useUI } from "@/lib/ui";
import { cn, haptic } from "@/lib/utils";

export function Lights() {
  const { data, isPending, isError } = useLights();
  const qc = useQueryClient();
  const open = useUI((s) => s.open);
  const lights = data?.lights ?? [];
  const online = lights.filter((l) => l.online);
  const anyOn = online.some((l) => l.on);

  if (!lights.length) {
    if (isPending || isError) return null;
    return (
      <ModuleCard title="Lights">
        <NoLights onFind={() => open("settings")} />
      </ModuleCard>
    );
  }
  return (
    <ModuleCard
      title="Lights"
      action={
        online.length > 1 && (
          <Button size="sm" variant="ghost" className="-mr-3" onClick={() => { haptic(); changeLight(qc, "all", { on: !anyOn }); }}>
            {anyOn ? "Turn all off" : "Turn all on"}
          </Button>
        )
      }
    >
      <div className={cn("grid gap-2.5", lights.length > 1 && "grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(168px,1fr))]")}>
        {lights.map((light) => <LightTile key={light.id} light={light} />)}
      </div>
    </ModuleCard>
  );
}

export function NoLights({ onFind }: { onFind: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <p className="min-w-0 flex-1 basis-52 text-sm text-muted-foreground">
        Turn on LAN Control for each light in the Govee Home app, then let GoKu find them.
      </p>
      <Button onClick={onFind}>Find my lights</Button>
    </div>
  );
}

/** Tap to switch, slide sideways to dim. The tile fills with the light's own colour. */
function LightTile({ light }: { light: Light }) {
  const qc = useQueryClient();
  const desktop = useIsDesktop();
  const { open, go, pickLight } = useUI.getState();
  const drag = useRef<{ x: number; from: number; width: number; moved: boolean } | null>(null);
  const lit = light.on && light.online;
  const name = lightName(light);

  function details() {
    pickLight(light.id);
    if (desktop) open("light");
    else go("lights");
  }

  return (
    <div className="lamp relative isolate overflow-hidden rounded-2xl bg-key" style={lampVars(light)}>
      <div
        aria-hidden
        className="absolute inset-0 -z-10 origin-left bg-(--lamp)/20 transition-[transform,opacity] duration-200 ease-out"
        style={{ transform: `scaleX(${lit ? light.brightness / 100 : 0})`, opacity: lit ? 1 : 0 }}
      />
      <button
        type="button"
        aria-pressed={light.on}
        aria-label={`${name}, ${!light.online ? "not responding" : light.on ? `on at ${light.brightness}%` : "off"}`}
        disabled={!light.online}
        className="flex h-[108px] w-full touch-pan-y flex-col items-start justify-between p-4 text-left"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, from: light.on ? light.brightness : 0, width: e.currentTarget.offsetWidth, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          if (!d.moved && Math.abs(e.clientX - d.x) < 8) return;
          if (!d.moved) {
            d.moved = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          const brightness = Math.round(Math.min(100, Math.max(1, d.from + ((e.clientX - d.x) / d.width) * 100)));
          if (brightness !== light.brightness || !light.on) changeLight(qc, light.id, light.on ? { brightness } : { on: true, brightness });
        }}
        onPointerCancel={() => { drag.current = null; }}
        onClick={() => {
          const moved = drag.current?.moved;
          drag.current = null;
          if (moved) return;
          haptic();
          changeLight(qc, light.id, { on: !light.on });
        }}
      >
        <Lightbulb className={cn("size-6", lit ? "fill-(--lamp) text-(--lamp)" : "text-muted-foreground")} strokeWidth={1.6} />
        <span className="w-full min-w-0">
          <span className="block truncate font-medium">{name}</span>
          <span className="block truncate text-[13px] tabular-nums text-muted-foreground">
            {!light.online ? "Not responding" : light.on ? `${light.brightness}%` : "Off"}
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label={`Color and settings for ${name}`}
        onClick={details}
        className="absolute right-1 top-1 flex size-11 items-center justify-center text-muted-foreground hover:text-foreground"
      >
        <SlidersHorizontal className="size-[18px]" strokeWidth={1.6} />
      </button>
    </div>
  );
}
