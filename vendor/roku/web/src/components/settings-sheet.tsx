import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Monitor, Moon, Radar, Sun, Tv } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { usePrefs, type Theme } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { InstallApp } from "./install-app";
import { LightSettings } from "./light-settings";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Segmented } from "./ui/segmented";
import { Sheet } from "./ui/sheet";

export function SettingsSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Settings">
      <div className="space-y-9">
        <Section title="Lights"><LightSettings /></Section>
        <TvSection />
        <Section title="Appearance">
          <ThemePicker />
          <Button variant="secondary" className="mt-3 w-full" onClick={() => useUI.getState().open("customize")}>Choose what to show</Button>
        </Section>
        <Section title="Install on this device"><InstallApp /></Section>
        <Section title="About">
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>
              GoKu talks to your Govee lights and Roku TV directly over your own network. It needs no account and sends nothing to the internet.
            </p>
            <p>
              App logos from{" "}
              <a className="text-foreground underline-offset-4 hover:underline" href="https://selfh.st/icons" target="_blank" rel="noreferrer">selfh.st/icons</a>{" "}
              (CC BY 4.0) and{" "}
              <a className="text-foreground underline-offset-4 hover:underline" href="https://simpleicons.org" target="_blank" rel="noreferrer">Simple Icons</a>{" "}
              (CC0). UI icons by{" "}
              <a className="text-foreground underline-offset-4 hover:underline" href="https://lucide.dev" target="_blank" rel="noreferrer">Lucide</a>.
            </p>
          </div>
        </Section>
      </div>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 text-[17px] font-semibold tracking-tight">{title}</h3>
      {children}
    </section>
  );
}

function ThemePicker() {
  const { theme, setTheme } = usePrefs();
  return (
    <Segmented<Theme>
      label="Theme"
      value={theme}
      onChange={setTheme}
      options={[
        { value: "system", label: "Auto", icon: <Monitor className="size-4" /> },
        { value: "light", label: "Light", icon: <Sun className="size-4" /> },
        { value: "dark", label: "Dark", icon: <Moon className="size-4" /> },
      ]}
    />
  );
}

function TvSection() {
  const qc = useQueryClient();
  const config = useQuery({ queryKey: ["config"], queryFn: api.config });
  const [ip, setIp] = useState("");
  const [subnet, setSubnet] = useState("");
  const current = config.data?.tv_ip ?? null;

  useEffect(() => {
    if (current) setIp(current);
  }, [current]);

  const save = useMutation({
    mutationFn: api.saveConfig,
    onSuccess: ({ tv_ip }) => {
      qc.setQueryData(["config"], { tv_ip });
      qc.invalidateQueries({ queryKey: ["status"] });
      qc.invalidateQueries({ queryKey: ["apps"] });
      toast.success("TV saved", { description: tv_ip });
    },
    onError: (e) => toast.error("Couldn't save", { description: e.message }),
  });

  const scan = useMutation({
    mutationFn: () => api.discover(subnet.trim() || undefined),
    onSuccess: (r) => {
      if (r.devices.length === 1 && !current) save.mutate(r.devices[0].ip);
    },
  });

  return (
    <Section title="TV">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(ip.trim());
        }}
      >
        <Input aria-label="Roku IP address or hostname" value={ip} onChange={(e) => setIp(e.target.value)} placeholder="192.168.1.50" inputMode="decimal" />
        <Button type="submit" disabled={!ip.trim() || ip.trim() === current || save.isPending}>
          {save.isPending ? <Loader2 className="animate-spin" /> : "Save"}
        </Button>
      </form>

      <Button className="mt-3 w-full" variant={current ? "secondary" : "default"} onClick={() => scan.mutate()} disabled={scan.isPending}>
        {scan.isPending ? <Loader2 className="animate-spin" /> : <Radar />}
        {scan.isPending ? "Looking for TVs…" : "Find my TV"}
      </Button>
      {scan.isError && <p role="alert" className="mt-3 text-sm text-destructive">{scan.error.message}</p>}
      {scan.data && (
        <div className="rise mt-3">
          <ul className="space-y-2">
            {scan.data.devices.map((d) => (
              <li key={d.ip}>
                <button
                  type="button"
                  onClick={() => save.mutate(d.ip)}
                  className={cn("key flex w-full items-center gap-3 rounded-[20px] px-4 py-3 text-left", d.ip === current && "ring-2 ring-accent")}
                >
                  <Tv className="size-5 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{d.name || "Roku"}</span>
                    <span className="block truncate text-[13px] text-muted-foreground">{[d.model, d.ip].filter(Boolean).join(" · ")}</span>
                  </span>
                  {d.ip === current ? <Check className="size-5 text-accent" /> : <span className="text-sm font-semibold text-accent">Use</span>}
                </button>
              </li>
            ))}
          </ul>
          {scan.data.devices.length === 0 && (
            <p className="text-sm">
              No Roku answered. On the TV, open Settings, System, Advanced system settings, then turn on Control by mobile apps.
            </p>
          )}
        </div>
      )}
      <details className="mt-1 text-sm text-muted-foreground">
        <summary className="cursor-pointer py-2 font-semibold hover:text-foreground">TV not showing up?</summary>
        <label className="block space-y-1.5 pt-1">
          <span>Search one part of your network (needed with Docker on Mac or Windows)</span>
          <Input value={subnet} onChange={(e) => setSubnet(e.target.value)} placeholder="192.168.1" inputMode="decimal" autoComplete="off" />
        </label>
      </details>
    </Section>
  );
}
