import { Gamepad2, House, Lightbulb, WifiOff } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { Header } from "@/components/header";
import { Toaster } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { isConfigured, useCommand, useStatus } from "@/lib/api";
import { useIsDesktop, useResolvedTheme } from "@/lib/hooks";
import { useRoomLight } from "@/lib/room";
import { usePrefs, type Zone } from "@/lib/store";
import { useUI, type Tab } from "@/lib/ui";
import { cn } from "@/lib/utils";
import { LightEditor } from "@/modules/light-editor";
import { MODULE_BY_ID } from "@/modules/registry";
import { KEYMAP } from "@/modules/shortcuts";

const loadPanels = () => import("@/components/panels");
const Panels = lazy(loadPanels);

export default function App() {
  useResolvedTheme();
  useRoomLight();
  useKeyboardShortcuts();
  const isDesktop = useIsDesktop();
  const tab = useUI((s) => s.tab);
  const { isError: lost } = useStatus(isConfigured);

  return (
    <>
      <div className="room-glow" aria-hidden />
      <Header />
      <main className="px-safe mx-auto max-w-6xl pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-1 lg:pb-6">
        <ConnectionNotice />
        {/* Without the server nothing here would respond, so nothing pretends to. */}
        <div inert={lost} className={cn("transition-opacity", lost && "opacity-40")}>
        {isDesktop ? (
          <div className="grid grid-cols-[320px_minmax(0,1fr)] items-start gap-16">
            <div className="sticky top-4"><Zone zone="remote" /></div>
            <Zone zone="dashboard" />
          </div>
        ) : (
          <div key={tab} className="rise mx-auto max-w-xl">
            {tab === "home" && <Zone zone="dashboard" />}
            {tab === "remote" && <Zone zone="remote" />}
            {tab === "lights" && <LightEditor />}
          </div>
        )}
        </div>
      </main>
      {!isDesktop && <TabBar />}
      <LazyPanels />
      <Toaster />
    </>
  );
}

/** Fetch the panels once the page is idle, so the first tap opens at once. */
function LazyPanels() {
  const [ready, setReady] = useState(false);
  const wanted = useUI((s) => s.panel !== null);
  useEffect(() => {
    const id = setTimeout(() => void loadPanels().then(() => setReady(true), () => {}), 1200);
    return () => clearTimeout(id);
  }, []);
  return ready || wanted ? <Suspense><Panels /></Suspense> : null;
}

/** What someone sees when they open the installed app away from home. */
function ConnectionNotice() {
  const { isError, isFetching, refetch } = useStatus(isConfigured);
  if (!isError) return null;
  return (
    <div role="alert" className="rise mx-auto mb-8 flex max-w-xl flex-wrap items-center gap-4 rounded-3xl bg-key p-5 lg:max-w-none">
      <WifiOff className="size-7 shrink-0 text-warning" />
      <div className="min-w-0 flex-1 basis-52">
        <h2 className="font-semibold">Can't reach GoKu at home</h2>
        <p className="text-sm text-muted-foreground">
          Join your home Wi-Fi and check that the GoKu server is running. This page reconnects by itself.
        </p>
      </div>
      <Button variant="secondary" onClick={() => refetch()} disabled={isFetching}>Try again</Button>
    </div>
  );
}

function Zone({ zone }: { zone: Zone }) {
  const ids = usePrefs((s) => s.layout[zone]);
  const hidden = usePrefs((s) => s.hidden);
  const open = useUI((s) => s.open);
  const shown = ids.filter((id) => !hidden.includes(id) && MODULE_BY_ID[id]);

  if (!shown.length) {
    return (
      <div className="py-10 text-center">
        <p className="mb-4 text-muted-foreground">Every module here is hidden.</p>
        <Button variant="secondary" onClick={() => open("customize")}>Choose modules</Button>
      </div>
    );
  }
  return (
    <div className={zone === "remote" ? "space-y-5" : "space-y-10"}>
      {shown.map((id) => {
        const Component = MODULE_BY_ID[id].component;
        return <Component key={id} />;
      })}
    </div>
  );
}

const TABS: { tab: Tab; label: string; icon: typeof House }[] = [
  { tab: "home", label: "Home", icon: House },
  { tab: "remote", label: "Remote", icon: Gamepad2 },
  { tab: "lights", label: "Lights", icon: Lightbulb },
];

function TabBar() {
  const tab = useUI((s) => s.tab);
  const go = useUI((s) => s.go);
  return (
    <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-40 bg-background px-4 pt-2">
      <div className="mx-auto grid max-w-sm grid-cols-3">
        {TABS.map(({ tab: id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={id === tab ? "page" : undefined}
            onClick={() => go(id)}
            className={cn(
              "flex h-13 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors",
              id === tab ? "text-foreground" : "text-muted-foreground",
            )}
          >
            <Icon className={cn("size-6", id === tab && "text-accent")} strokeWidth={1.6} />
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}

function useKeyboardShortcuts() {
  const cmd = useCommand();
  useEffect(() => {
    function onKey(ev: KeyboardEvent) {
      // Read the panel directly and listen in the capture phase: otherwise the
      // Escape that closes a panel would also send "Home" to the TV.
      if (useUI.getState().panel || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el?.closest("input, textarea, select, button, a, summary, [contenteditable], [role=dialog], [role=slider]")) return;
      const key = KEYMAP[ev.key];
      if (!key) return;
      ev.preventDefault();
      cmd.key(key);
    }
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [cmd]);
}
