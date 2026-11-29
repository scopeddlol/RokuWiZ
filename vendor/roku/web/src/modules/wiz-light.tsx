import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lightbulb, Power, RefreshCw, Settings2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ModuleCard } from "@/components/module-card";
import { Button } from "@/components/ui/button";
import { useUI } from "@/lib/ui";
import { lightColor, useWizSettings, wizRequest, type Light, type Pilot } from "@/lib/wiz";

const scenes = ["Ocean", "Romance", "Sunset", "Party", "Fireplace", "Cozy", "Forest", "Pastel colors", "Wake up", "Bedtime", "Warm white", "Daylight", "Cool white", "Night light", "Focus", "Relax", "True colors", "TV time", "Plant growth", "Spring", "Summer", "Fall", "Deep dive", "Jungle", "Mojito", "Club", "Christmas", "Halloween", "Candlelight", "Golden white", "Pulse", "Steampunk"];
const swatches = ["#ffad68", "#ff65aa", "#a28bff", "#5ba8ff", "#61e1b0"];

export function WizLight() {
  const settings = useWizSettings();
  const qc = useQueryClient();
  const open = useUI(s => s.open);
  const busy = useIsMutating({ mutationKey: ["wiz"] }) > 0;
  const lock = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [temperature, setTemperature] = useState(2700);
  const [color, setColor] = useState("#ffc078");
  const [scene, setScene] = useState(1);
  const light = useQuery({
    queryKey: ["wiz-light", settings.data?.ip],
    queryFn: ({ signal }) => wizRequest<Light>("/api/light", undefined, signal),
    enabled: !!settings.data && !busy,
    refetchInterval: dirty ? false : 8000,
    refetchOnWindowFocus: !dirty,
    retry: false,
  });
  const data = light.data;
  // Keep drafts stable during a refresh or a color-picker interaction.
  useEffect(() => {
    if (!data || dirty) return;
    setBrightness(data.dimming ?? 100);
    setTemperature(data.temp ?? 2700);
    setColor(lightColor(data));
    setScene(data.sceneId || 1);
  }, [data, dirty]);
  useEffect(() => { setDirty(false); }, [settings.data?.ip]);
  const update = useMutation({
    mutationKey: ["wiz"],
    mutationFn: async (params: Pilot) => {
      await qc.cancelQueries({ queryKey: ["wiz-light"] });
      return wizRequest<Light>("/api/light", params);
    },
    onSuccess: result => {
      qc.setQueryData(["wiz-light", settings.data?.ip], result);
      setDirty(false);
      toast.success("Light updated", { id: "wiz-result" });
    },
    onError: (e: Error) => {
      toast.error("Could not confirm light setting", { id: "wiz-result", description: e.message });
      qc.invalidateQueries({ queryKey: ["wiz-light"] });
    },
    onSettled: () => { lock.current = false; },
  });
  function apply(params: Pilot) {
    if (busy || lock.current) return;
    lock.current = true;
    update.mutate(params);
  }
  function applyColor(hex: string) {
    apply({ state: true, r: parseInt(hex.slice(1, 3), 16), g: parseInt(hex.slice(3, 5), 16), b: parseInt(hex.slice(5, 7), 16) });
  }
  const ready = !!data && !light.isError && !busy;
  return (
    <ModuleCard title="WiZ lighting" icon={Lightbulb} action={<Button variant="ghost" size="icon-sm" aria-label="Light connection settings" onClick={() => open("settings")}><Settings2 /></Button>} bodyClassName="space-y-5 p-5 pt-2">
      <div className="flex items-center gap-4 rounded-2xl border bg-background/40 p-4">
        <div className="light-preview" data-on={!!data?.state && !light.isError} style={{ color: lightColor(data) }}><Lightbulb className="size-10" strokeWidth={1.4} /></div>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">Your light</h3>
          <p className="text-sm text-muted-foreground" role="status">{busy ? "Updating…" : light.isError ? "Disconnected" : data ? data.state ? "On · connected locally" : "Off · connected locally" : "Connecting…"}</p>
          <p className="truncate font-mono text-xs text-muted-foreground">{settings.data?.ip || "Set address in Settings"}</p>
        </div>
        <Button variant={data?.state ? "default" : "secondary"} size="icon" aria-label={data?.state ? "Turn light off" : "Turn light on"} aria-pressed={!!data?.state} disabled={!ready} onClick={() => apply({ state: !data?.state })}><Power /></Button>
      </div>
      {(light.isError || settings.isError) && <p className="text-sm text-destructive" role="alert">{light.error?.message || settings.error?.message} Update the address in Settings or retry below.</p>}
      {update.isError && <p className="text-sm text-destructive" role="alert">{update.error.message} Refresh to read the bulb’s current state.</p>}
      <fieldset disabled={!ready} className="space-y-5 disabled:opacity-50">
        <form onSubmit={e => { e.preventDefault(); apply({ dimming: brightness }); }} className="space-y-2">
          <div className="flex justify-between text-sm"><label htmlFor="wiz-brightness">Brightness</label><output htmlFor="wiz-brightness">{brightness}%</output></div>
          <input id="wiz-brightness" className="wiz-range" type="range" min="10" max="100" value={brightness} onChange={e => { setDirty(true); setBrightness(Number(e.target.value)); }} />
          <Button variant="secondary" size="sm" type="submit">Apply brightness</Button>
        </form>
        <form onSubmit={e => { e.preventDefault(); apply({ state: true, temp: temperature }); }} className="space-y-2">
          <div className="flex justify-between text-sm"><label htmlFor="wiz-temperature">White temperature</label><output htmlFor="wiz-temperature">{temperature} K</output></div>
          <input id="wiz-temperature" className="wiz-range wiz-temperature" type="range" min="2200" max="6500" step="50" value={temperature} onChange={e => { setDirty(true); setTemperature(Number(e.target.value)); }} />
          <Button variant="secondary" size="sm" type="submit">Apply white</Button>
        </form>
        <form onSubmit={e => { e.preventDefault(); applyColor(color); }} className="space-y-3">
          <label htmlFor="wiz-color" className="block text-sm">Color <span className="float-right font-mono text-muted-foreground">{color.toUpperCase()}</span></label>
          <div className="flex flex-wrap items-center gap-3">
            {swatches.map(hex => <button key={hex} type="button" className="size-8 rounded-full border-2 border-input" style={{ backgroundColor: hex }} aria-label={`Set color ${hex}`} onClick={() => applyColor(hex)} />)}
            <input id="wiz-color" type="color" className="h-9 w-12 cursor-pointer rounded border border-input bg-key" value={color} onChange={e => { setDirty(true); setColor(e.target.value); }} />
          </div>
          <Button variant="secondary" size="sm" type="submit">Apply color</Button>
        </form>
        <div className="space-y-2">
          <h3 className="text-sm">Quick moods</h3>
          <div className="grid grid-cols-3 gap-2">
            <Button size="sm" variant="outline" onClick={() => apply({ state: true, temp: 2200, dimming: 35 })}>Unwind</Button>
            <Button size="sm" variant="outline" onClick={() => apply({ state: true, temp: 3000, dimming: 80 })}>Everyday</Button>
            <Button size="sm" variant="outline" onClick={() => apply({ state: true, temp: 5000, dimming: 100 })}>Focus</Button>
          </div>
        </div>
        <form className="space-y-2" onSubmit={e => { e.preventDefault(); apply({ state: true, sceneId: scene }); }}>
          <label htmlFor="wiz-scene" className="block text-sm">WiZ scene</label>
          <div className="flex flex-wrap gap-2">
            <select id="wiz-scene" className="h-10 min-w-32 flex-1 rounded-xl border border-input bg-key px-3 text-sm" value={scene} onChange={e => { setDirty(true); setScene(Number(e.target.value)); }}>{scenes.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}</select>
            <Button variant="secondary" type="submit">Apply scene</Button>
          </div>
          <p className="text-xs text-muted-foreground">{data?.sceneId ? `Active scene: ${scenes[data.sceneId - 1] || data.sceneId}. ` : ""}Scene support depends on your bulb.</p>
        </form>
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <span className="text-xs text-muted-foreground">{dirty ? "Unapplied changes · choose an Apply button" : "State read directly from your bulb"}</span>
        <Button variant="ghost" size="sm" disabled={busy || light.isFetching} onClick={() => { setDirty(false); settings.refetch(); light.refetch(); }}><RefreshCw className={light.isFetching ? "animate-spin" : ""} />Refresh</Button>
      </div>
    </ModuleCard>
  );
}
