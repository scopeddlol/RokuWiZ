import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Lightbulb, Loader2, Radar, Trash2 } from "lucide-react";
import { useState } from "react";
import { lampVars } from "@/lib/color";
import { lightName, lightsApi, setLights, useLights, type Light } from "@/lib/lights";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function LightSettings() {
  const { data } = useLights();
  const qc = useQueryClient();
  const [subnet, setSubnet] = useState("");
  const [ip, setIp] = useState("");
  const lights = data?.lights ?? [];

  const scan = useMutation({
    mutationFn: () => lightsApi.scan(subnet.trim() || undefined),
    onSuccess: ({ lights: found }) => {
      const added = found.length - lights.length;
      setLights(qc, found);
      if (added > 0) toast.success(added === 1 ? "Found a light" : `Found ${added} lights`);
    },
  });
  const add = useMutation({
    mutationFn: () => lightsApi.add(ip.trim()),
    onSuccess: (light) => {
      setLights(qc, [...lights.filter((l) => l.id !== light.id), light]);
      setIp("");
      toast.success("Light added", { description: light.online ? undefined : "It hasn't answered yet. GoKu keeps trying." });
    },
  });

  return (
    <div className="space-y-3">
      {lights.length > 0 && (
        <ul className="space-y-2">
          {lights.map((light) => <LightRow key={light.id} light={light} />)}
        </ul>
      )}
      <Button className="w-full" onClick={() => scan.mutate()} disabled={scan.isPending}>
        {scan.isPending ? <Loader2 className="animate-spin" /> : <Radar />}
        {scan.isPending ? "Looking for lights…" : lights.length ? "Find more lights" : "Find my lights"}
      </Button>
      {scan.isError && <p role="alert" className="text-sm text-destructive">{scan.error.message}</p>}
      {scan.data?.lights.length === 0 && (
        <p className="text-sm">
          No lights answered. In the Govee Home app, open the light's settings and turn on LAN Control. Then try again.
        </p>
      )}
      <details className="text-sm text-muted-foreground">
        <summary className="cursor-pointer py-2 font-semibold hover:text-foreground">Light not showing up?</summary>
        <div className="space-y-4 pt-1">
          <label className="block space-y-1.5">
            <span>Search one part of your network (needed with Docker on Mac or Windows)</span>
            <Input value={subnet} onChange={(e) => setSubnet(e.target.value)} placeholder="192.168.1" inputMode="decimal" autoComplete="off" />
          </label>
          <form className="space-y-1.5" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
            <label htmlFor="light-ip">Or add a light by its IP address</label>
            <div className="flex gap-2">
              <Input id="light-ip" value={ip} onChange={(e) => setIp(e.target.value)} placeholder="192.168.1.60" inputMode="decimal" autoComplete="off" />
              <Button type="submit" variant="secondary" disabled={!ip.trim() || add.isPending}>Add</Button>
            </div>
            {add.isError && <p role="alert" className="text-destructive">{add.error.message}</p>}
          </form>
        </div>
      </details>
    </div>
  );
}

function LightRow({ light }: { light: Light }) {
  const qc = useQueryClient();
  const { data } = useLights();
  const [name, setName] = useState(lightName(light));
  const lights = data?.lights ?? [];
  const failed = (e: Error) => toast.error("Couldn't save", { description: e.message });
  const rename = useMutation({
    mutationFn: () => lightsApi.rename(light.id, name.trim()),
    onSuccess: (saved) => setLights(qc, lights.map((l) => (l.id === saved.id ? saved : l))),
    onError: failed,
  });
  const forget = useMutation({
    mutationFn: () => lightsApi.forget(light.id),
    onSuccess: () => {
      setLights(qc, lights.filter((l) => l.id !== light.id));
      toast.success(`Removed ${lightName(light)}`);
    },
    onError: failed,
  });
  const lit = light.on && light.online;

  return (
    <li className="lamp flex items-center gap-3 rounded-[20px] bg-key py-2 pl-4 pr-1.5" style={lampVars(light)}>
      <Lightbulb className={cn("size-5 shrink-0", lit ? "fill-(--lamp) text-(--lamp)" : "text-muted-foreground")} />
      <form
        className="min-w-0 flex-1"
        onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}
      >
        <input
          aria-label={`Name of ${lightName(light)}`}
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => {
            if (!name.trim()) setName(lightName(light));
            else if (name.trim() !== lightName(light)) rename.mutate();
          }}
          enterKeyHint="done"
          className="w-full truncate rounded-lg bg-transparent text-base font-semibold"
        />
        <div className="truncate text-[13px] text-muted-foreground">
          {[light.model, light.ip, !light.online && "not responding"].filter(Boolean).join(" · ")}
        </div>
      </form>
      <Button variant="ghost" size="icon" aria-label={`Remove ${lightName(light)}`} className="hover:text-destructive" disabled={forget.isPending} onClick={() => forget.mutate()}>
        <Trash2 />
      </Button>
    </li>
  );
}
