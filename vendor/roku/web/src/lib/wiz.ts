import { useQuery } from "@tanstack/react-query";

export type Light = {
  ip: string;
  state: boolean;
  dimming?: number;
  temp?: number;
  r?: number;
  g?: number;
  b?: number;
  sceneId?: number;
};
export type Pilot = Partial<Omit<Light, "ip">>;

export async function wizRequest<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: signal ?? AbortSignal.timeout(10_000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Could not reach the light server.");
  return data as T;
}

export function useWizSettings() {
  return useQuery({ queryKey: ["wiz-settings"], queryFn: ({ signal }) => wizRequest<{ ip: string }>("/api/settings", undefined, signal), retry: false });
}

export function lightColor(light?: Light) {
  if (light && [light.r, light.g, light.b].every(v => Number.isInteger(v))) {
    return "#" + [light.r!, light.g!, light.b!].map(v => v.toString(16).padStart(2, "0")).join("");
  }
  return (light?.temp ?? 2700) < 3000 ? "#ffc078" : (light?.temp ?? 2700) < 4500 ? "#ffdfb6" : "#d6e9ff";
}
