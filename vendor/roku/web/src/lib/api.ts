import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { recall, remember } from "./persist";
import { toast } from "./toast";
import { haptic } from "./utils";

export type Status = {
  configured: boolean;
  reachable: boolean;
  tv_ip?: string;
  device?: { name: string | null; model: string | null; power: string | null; is_tv: boolean };
  app?: { id: string | null; name: string | null; screensaver: boolean };
  player?: { state: string | null; position_ms: number | null; duration_ms: number | null };
};

export type App = { id: string; name: string; type: string };

export type StepType = "keypress" | "launch" | "delay" | "text";
export type Step = { type: StepType; value: string | number };
export type Macro = { name: string; icon: string; steps: Step[] };

export type Discovered = { ip: string; name: string | null; model: string | null };

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(path, {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new ApiError(data.error || resp.statusText, resp.status, data.code);
  return data as T;
}

export const post = <T,>(path: string, body?: unknown) =>
  request<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  status: () => request<Status>("/api/status"),
  apps: () => request<App[]>("/api/apps"),
  macros: () => request<Macro[]>("/api/macros"),
  config: () => request<{ tv_ip: string | null }>("/api/config"),
  discover: (subnet?: string) =>
    request<{ devices: Discovered[]; interfaces: string[] }>(
      "/api/discover" + (subnet ? `?subnet=${encodeURIComponent(subnet)}` : ""),
    ),
  keypress: (key: string) => post(`/api/keypress/${encodeURIComponent(key)}`),
  launch: (id: string) => post(`/api/launch/${encodeURIComponent(id)}`),
  text: (text: string) => post("/api/text", { text }),
  runMacro: (name: string) => post(`/api/macro/${encodeURIComponent(name)}`),
  saveMacros: (macros: Macro[]) => post<Macro[]>("/api/macros", macros),
  saveConfig: (tv_ip: string) => post<{ tv_ip: string }>("/api/config", { tv_ip }),
};

export const iconUrl = (id: string) => `/api/icon/${encodeURIComponent(id)}`;

// -- hooks -----------------------------------------------------------------

/** Pass `select` to re-render only when that slice of the status changes. */
export function useStatus<T = Status>(select?: (status: Status) => T) {
  return useQuery({
    queryKey: ["status"],
    queryFn: api.status,
    refetchInterval: 2000,
    // One dropped request on Wi-Fi isn't an outage.
    retry: 1,
    retryDelay: 700,
    select,
  });
}

export const isConfigured = (s: Status) => s.configured;
export const useConfigured = () => !!useStatus(isConfigured).data;

/** Fetches, and keeps the answer on the device for the next launch. */
const remembered = <T,>(name: string, load: () => Promise<T>) => ({
  queryFn: async () => {
    const data = await load();
    remember(name, data);
    return data;
  },
  initialData: () => recall<T>(name),
  initialDataUpdatedAt: 0,
});

export function useApps(enabled = true) {
  return useQuery({
    queryKey: ["apps"],
    ...remembered("apps", api.apps),
    enabled,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

export function useMacros() {
  return useQuery({ queryKey: ["macros"], ...remembered("macros", api.macros) });
}

function reportError(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  // Same id -> a burst of failed keypresses shows one toast, not twenty.
  toast.error("Couldn't reach the TV", { id: "tv-error", description: message });
}

/**
 * Commands leave one at a time, so fast presses reach the TV in the order they
 * were made. A failure drops the rest instead of replaying them later.
 */
const queue: (() => Promise<unknown>)[] = [];
let sending = false;

/** True while a press is still on its way; a held key waits for it. */
export const isSending = () => sending;

async function drain(done: () => void) {
  if (sending) return;
  sending = true;
  try {
    while (queue.length) await queue.shift()!();
    done();
  } catch (err) {
    queue.length = 0;
    reportError(err);
  } finally {
    sending = false;
  }
}

/** Fire-and-forget remote command; nudges a status refresh shortly after. */
export function useCommand() {
  const qc = useQueryClient();
  return useMemo(() => {
    let timer = 0;
    const refresh = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => qc.invalidateQueries({ queryKey: ["status"] }), 450);
    };
    const send = (command: () => Promise<unknown>) => {
      queue.push(command);
      void drain(refresh);
    };
    return {
      key: (key: string) => {
        haptic();
        send(() => api.keypress(key));
      },
      launch: (id: string) => {
        haptic(12);
        send(() => api.launch(id));
      },
    };
  }, [qc]);
}

export function useSaveMacros() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.saveMacros,
    onSuccess: (saved) => {
      qc.setQueryData(["macros"], saved);
      remember("macros", saved);
    },
  });
}
