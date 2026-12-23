import { create } from "zustand";

export type Tab = "home" | "remote" | "lights";
export type Panel = "settings" | "customize" | "automations" | "light";

const TABS: Tab[] = ["home", "remote", "lights"];
const wanted = new URLSearchParams(location.search).get("tab") as Tab;

type UI = {
  /** Which slide-over panel is open. */
  panel: Panel | null;
  tab: Tab;
  /** The light being edited, or "all". */
  light: string | null;
  open: (panel: Panel | null) => void;
  go: (tab: Tab) => void;
  pickLight: (id: string) => void;
};

export const useUI = create<UI>((set) => ({
  panel: null,
  tab: TABS.includes(wanted) ? wanted : "home",
  light: null,
  open: (panel) => set({ panel }),
  go: (tab) => {
    history.replaceState(null, "", tab === "home" ? "/" : `/?tab=${tab}`);
    scrollTo(0, 0);
    set({ tab });
  },
  pickLight: (light) => set({ light }),
}));
