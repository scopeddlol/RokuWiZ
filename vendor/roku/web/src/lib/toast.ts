import { create } from "zustand";

type Options = { id?: string; description?: string; action?: { label: string; onClick: () => void }; sticky?: boolean };
export type Toast = Options & { id: string; title: string; tone: "success" | "error" | "info" };

export const useToasts = create<{ toasts: Toast[] }>(() => ({ toasts: [] }));

let count = 0;
const timers = new Map<string, number>();

export function dismiss(id: string) {
  clearTimeout(timers.get(id));
  useToasts.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
}

function show(tone: Toast["tone"], title: string, { id = `t${++count}`, ...rest }: Options = {}) {
  const next: Toast = { ...rest, id, title, tone };
  // The same id replaces its toast, so a burst of failures shows one message.
  useToasts.setState((s) => ({
    toasts: s.toasts.some((t) => t.id === id)
      ? s.toasts.map((t) => (t.id === id ? next : t))
      : [...s.toasts.slice(-2), next],
  }));
  clearTimeout(timers.get(id));
  if (!rest.sticky) timers.set(id, window.setTimeout(() => dismiss(id), tone === "error" ? 5000 : 2600));
}

export const toast = {
  success: (title: string, options?: Options) => show("success", title, options),
  error: (title: string, options?: Options) => show("error", title, options),
  info: (title: string, options?: Options) => show("info", title, options),
};
