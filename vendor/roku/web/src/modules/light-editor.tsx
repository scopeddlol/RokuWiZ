import { useQueryClient } from "@tanstack/react-query";
import { Power } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { css, hsToRgb, kelvinToRgb, lampVars, lightRgb, rgbToHs, TEMP_MAX, TEMP_MIN, type RGB } from "@/lib/color";
import { changeLight, lightName, useLights, type LightChange } from "@/lib/lights";
import { useUI } from "@/lib/ui";
import { cn, haptic } from "@/lib/utils";
import { NoLights } from "./lights";

type Mode = "color" | "white";

const MOODS: { name: string; change: LightChange & { brightness: number } }[] = [
  { name: "Unwind", change: { temp: 2200, brightness: 35 } },
  { name: "Everyday", change: { temp: 3000, brightness: 80 } },
  { name: "Focus", change: { temp: 5000, brightness: 100 } },
  { name: "Movie", change: { color: { r: 38, g: 70, b: 255 }, brightness: 18 } },
  { name: "Lagoon", change: { color: { r: 0, g: 220, b: 170 }, brightness: 60 } },
  { name: "Blossom", change: { color: { r: 255, g: 90, b: 150 }, brightness: 55 } },
];

export function LightEditor() {
  const { data, isError } = useLights();
  const qc = useQueryClient();
  const picked = useUI((s) => s.light);
  const pick = useUI((s) => s.pickLight);
  const open = useUI((s) => s.open);
  const [wanted, setWanted] = useState<Mode | null>(null);

  const lights = data?.lights ?? [];
  const online = lights.filter((l) => l.online);
  if (!lights.length) {
    if (isError) return null;
    return <div className="surface p-5"><NoLights onFind={() => open("settings")} /></div>;
  }

  const all = picked === "all" && online.length > 1;
  const light = all ? (online.find((l) => l.on) ?? online[0]) : (lights.find((l) => l.id === picked) ?? online[0] ?? lights[0]);
  const target = all ? "all" : light.id;
  const on = all ? online.some((l) => l.on) : light.on;
  const mode = wanted ?? (light.color ? "color" : "white");
  const rgb = lightRgb(light);
  // Picking a colour also lights the lamp: that is what the tap was for.
  const dark = all ? online.some((l) => !l.on) : !light.on;
  const set = (change: LightChange) => changeLight(qc, target, dark ? { on: true, ...change } : change);

  return (
    <div className="lamp space-y-5" style={lampVars(light)}>
      {lights.length > 1 && (
        <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4" role="group" aria-label="Which light">
          {[...(online.length > 1 ? [{ id: "all", label: "All lights" }] : []), ...lights.map((l) => ({ id: l.id, label: lightName(l) }))].map((l) => (
            <button
              key={l.id}
              type="button"
              aria-pressed={l.id === target}
              onClick={() => { pick(l.id); setWanted(null); }}
              className={cn("h-11 max-w-48 shrink-0 truncate rounded-2xl px-4 text-sm font-semibold", l.id === target ? "bg-accent text-accent-foreground" : "bg-key text-muted-foreground")}
            >
              {l.label}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="truncate text-2xl font-bold tracking-tight">{all ? "All lights" : lightName(light)}</h2>
          <p className="text-sm text-muted-foreground" role="status">
            {!light.online ? "Not responding" : !on ? "Off" : `${light.brightness}% · ${light.color ? "color" : `${light.temp ?? 2700} K white`}`}
          </p>
        </div>
        {light.online && (
          <Button
            size="icon"
            variant={on ? "default" : "secondary"}
            className="size-14 rounded-full"
            aria-label={on ? "Turn off" : "Turn on"}
            aria-pressed={on}
            onClick={() => { haptic(); changeLight(qc, target, { on: !on }); }}
          >
            <Power className="size-6" />
          </Button>
        )}
      </div>

      {!light.online ? (
        <div className="surface space-y-4 p-5">
          <p className="text-muted-foreground">
            GoKu keeps trying. Check that the light has power, and that LAN Control is on for it in the Govee Home app.
          </p>
          <Button variant="secondary" onClick={() => open("settings")}>Light settings</Button>
        </div>
      ) : (
        <>
          <Disc mode={mode} rgb={rgb} temp={light.temp ?? 4000} dim={!on} onColor={(color) => set({ color })} onTemp={(temp) => set({ temp })} />
          <Segmented<Mode>
            label="Kind of light"
            value={mode}
            onChange={setWanted}
            options={[{ value: "color", label: "Color" }, { value: "white", label: "White" }]}
          />
          <label className="block">
            <span className="mb-2 flex justify-between text-sm font-semibold">
              Brightness <output className="tabular-nums text-muted-foreground">{light.brightness}%</output>
            </span>
            <input
              type="range"
              min={1}
              max={100}
              value={light.brightness}
              onChange={(e) => set({ brightness: Number(e.target.value) })}
              className="lamp-range"
              // The thumb's centre travels inside the track by half its own width.
              style={{ "--fill": `calc(${light.brightness}% + ${(0.75 * (100 - 2 * light.brightness)) / 100}rem)` } as React.CSSProperties}
            />
          </label>
          <div className="grid grid-cols-3 gap-2.5">
            {MOODS.map(({ name, change }) => (
              <button
                key={name}
                type="button"
                onClick={() => { haptic(); set(change); setWanted(null); }}
                className="key flex h-14 items-center gap-2.5 rounded-[18px] px-3.5 text-sm font-semibold"
              >
                <span aria-hidden className="size-4 shrink-0 rounded-full" style={{ background: css(change.color ?? kelvinToRgb(change.temp!)) }} />
                {name}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const WHEEL =
  "radial-gradient(circle closest-side, #fff, transparent), conic-gradient(#f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)";
const WHITES = `linear-gradient(90deg, ${[2000, 3000, 4500, 6500, 9000].map((k) => css(kelvinToRgb(k))).join(", ")})`;

/** One large disc for both jobs: a colour wheel, or warm to cool white. */
function Disc({ mode, rgb, temp, dim, onColor, onTemp }: {
  mode: Mode;
  rgb: RGB;
  temp: number;
  dim: boolean;
  onColor: (c: RGB) => void;
  onTemp: (k: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { h, s } = rgbToHs(rgb);
  const span = TEMP_MAX - TEMP_MIN;
  const angle = (h * Math.PI) / 180;
  const x = mode === "color" ? 50 + 50 * s * Math.sin(angle) : 8 + 84 * clamp((temp - TEMP_MIN) / span, 0, 1);
  const y = mode === "color" ? 50 - 50 * s * Math.cos(angle) : 50;

  function at(e: React.PointerEvent) {
    const box = ref.current!.getBoundingClientRect();
    const px = (e.clientX - box.left) / box.width - 0.5;
    const py = (e.clientY - box.top) / box.height - 0.5;
    if (mode === "color") onColor(hsToRgb((Math.atan2(px, -py) * 180 / Math.PI + 360) % 360, Math.min(1, Math.hypot(px, py) * 2)));
    else onTemp(Math.round((TEMP_MIN + clamp((px + 0.42) / 0.84, 0, 1) * span) / 50) * 50);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const dx = { ArrowRight: 1, ArrowLeft: -1 }[e.key] ?? 0;
    const dy = { ArrowUp: 1, ArrowDown: -1 }[e.key] ?? 0;
    if (!dx && !dy) return;
    e.preventDefault();
    if (mode === "white") onTemp(clamp(temp + (dx + dy) * 100, TEMP_MIN, TEMP_MAX));
    else onColor(hsToRgb((h + dx * 6 + 360) % 360, clamp(s + dy * 0.06, 0, 1)));
  }

  return (
    <div
      ref={ref}
      data-vaul-no-drag
      role="slider"
      tabIndex={0}
      aria-label={mode === "color" ? "Color. Left and right change the hue, up and down the strength." : "White, from warm to cool"}
      aria-valuemin={mode === "color" ? 0 : TEMP_MIN}
      aria-valuemax={mode === "color" ? 360 : TEMP_MAX}
      aria-valuenow={Math.round(mode === "color" ? h : temp)}
      aria-valuetext={mode === "color" ? `Hue ${Math.round(h)} degrees, strength ${Math.round(s * 100)}%` : `${temp} kelvin`}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); at(e); }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e); }}
      className={cn("relative mx-auto aspect-square w-[min(84%,20rem,33dvh)] cursor-pointer touch-none rounded-full transition-opacity", dim && "opacity-50")}
      style={{ background: mode === "color" ? WHEEL : WHITES, boxShadow: `0 0 70px -14px ${css(rgb)}` }}
    >
      <span
        aria-hidden
        className="absolute size-11 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white shadow-[0_2px_12px_rgb(0_0_0/0.5)]"
        style={{ left: `${x}%`, top: `${y}%`, background: mode === "color" ? css(hsToRgb(h, s)) : css(kelvinToRgb(temp)) }}
      />
    </div>
  );
}
