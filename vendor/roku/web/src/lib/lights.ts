import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { post, request } from "./api";
import type { RGB } from "./color";
import { recall, remember } from "./persist";
import { toast } from "./toast";

export type Light = {
  id: string;
  name: string;
  model: string;
  ip: string;
  online: boolean;
  on: boolean;
  brightness: number;
  color: RGB | null;
  temp: number | null;
};

export type LightChange = { on?: boolean; brightness?: number; color?: RGB; temp?: number };

type LightsData = { lights: Light[]; scanning?: boolean };

const KEY = ["lights"];
const path = (id: string, action = "") => `/api/lights/${encodeURIComponent(id)}${action}`;

export const lightsApi = {
  list: () => request<LightsData>("/api/lights"),
  scan: (subnet?: string) => post<LightsData>("/api/lights/scan", subnet ? { subnet } : {}),
  add: (ip: string) => post<Light>("/api/lights/add", { ip }),
  rename: (id: string, name: string) => post<Light>(path(id, "/rename"), { name }),
  forget: (id: string) => post(path(id, "/forget"), {}),
};

export const lightName = (light: Light) => light.name || light.model || "Govee light";

/** Lights changed here a moment ago keep the local value, so a slow poll can't pull a slider back. */
const touched = new Map<string, number>();
const SETTLE_MS = 1500;

function merge(qc: QueryClient, incoming: Light[]) {
  const current = qc.getQueryData<LightsData>(KEY)?.lights ?? [];
  return incoming.map((light) => {
    const local = current.find((l) => l.id === light.id);
    return local && Date.now() - (touched.get(light.id) ?? 0) < SETTLE_MS
      ? { ...local, online: light.online, name: light.name, model: light.model }
      : light;
  });
}

export function setLights(qc: QueryClient, lights: Light[]) {
  qc.setQueryData<LightsData>(KEY, { lights });
  remember("lights", { lights });
}

export function useLights() {
  const qc = useQueryClient();
  return useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const data = await lightsApi.list();
      const lights = merge(qc, data.lights);
      remember("lights", { lights });
      return { ...data, lights };
    },
    initialData: () => recall<LightsData>("lights"),
    initialDataUpdatedAt: 0,
    refetchInterval: 4000,
    retry: false,
  });
}

function applyLocally(light: Light, change: LightChange): Light {
  return {
    ...light,
    ...("on" in change && { on: change.on! }),
    ...(change.brightness != null && { brightness: change.brightness }),
    ...(change.color && { color: change.color, temp: null }),
    ...(change.temp != null && { temp: change.temp, color: null }),
  };
}

/** Later changes win; colour and white replace each other, and "off" is sent alone. */
function combine(a: LightChange, b: LightChange): LightChange {
  if (b.on === false) return { on: false };
  const next = { ...a, ...b };
  if (b.color) delete next.temp;
  if (b.temp != null) delete next.color;
  if (next.on === false) delete next.on;
  return next;
}

const GAP_MS = 120;
type Channel = { pending: LightChange | null; busy: boolean };
const channels = new Map<string, Channel>();

/** One request at a time per light, always carrying the newest value. */
async function pump(qc: QueryClient, target: string, channel: Channel) {
  if (channel.busy) return;
  channel.busy = true;
  while (channel.pending) {
    const change = channel.pending;
    channel.pending = null;
    const started = Date.now();
    try {
      const result = await post<Light | LightsData>(path(target), change);
      if (!channel.pending) {
        const updated = "lights" in result ? result.lights : [result];
        const now = qc.getQueryData<LightsData>(KEY)?.lights ?? [];
        setLights(qc, now.map((l) => updated.find((u) => u.id === l.id) ?? l));
      }
    } catch (e) {
      channel.pending = null;
      touched.clear();
      toast.error("That light didn't respond", { id: "light-error", description: (e as Error).message });
      qc.invalidateQueries({ queryKey: KEY });
    }
    const wait = GAP_MS - (Date.now() - started);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }
  channel.busy = false;
}

/** Change one light, or "all". The interface updates at once; the light follows. */
export function changeLight(qc: QueryClient, target: string, change: LightChange) {
  qc.cancelQueries({ queryKey: KEY });
  const lights = qc.getQueryData<LightsData>(KEY)?.lights ?? [];
  qc.setQueryData<LightsData>(KEY, {
    lights: lights.map((l) => {
      if ((target !== "all" && l.id !== target) || !l.online) return l;
      touched.set(l.id, Date.now());
      return applyLocally(l, change);
    }),
  });
  const channel = channels.get(target) ?? { pending: null, busy: false };
  channels.set(target, channel);
  channel.pending = combine(channel.pending ?? {}, change);
  void pump(qc, target, channel);
}
