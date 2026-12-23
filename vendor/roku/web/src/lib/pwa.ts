import { create } from "zustand";
import { toast } from "./toast";

type InstallEvent = Event & { prompt: () => Promise<void> };

/** The browser's own install prompt, when it offers one (Chrome, Edge, Android). */
export const useInstall = create<{ prompt: InstallEvent | null }>(() => ({ prompt: null }));

export const isInstalled = () =>
  matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

export const isIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export async function install() {
  const { prompt } = useInstall.getState();
  await prompt?.prompt();
  useInstall.setState({ prompt: null });
}

export function startPwa() {
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    useInstall.setState({ prompt: e as InstallEvent });
  });
  addEventListener("appinstalled", () => useInstall.setState({ prompt: null }));

  // Browsers only allow service workers over HTTPS or on localhost.
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  addEventListener("load", async () => {
    const reg = await navigator.serviceWorker.register("/sw.js").catch(() => null);
    if (!reg) return;
    let updating = false;
    const offer = (worker: ServiceWorker | null) => {
      // No controller means this is the first visit, not an update.
      if (!worker || !navigator.serviceWorker.controller) return;
      toast.info("A new version is ready", {
        id: "update",
        sticky: true,
        action: { label: "Update", onClick: () => { updating = true; worker.postMessage("update"); } },
      });
    };
    offer(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const worker = reg.installing;
      worker?.addEventListener("statechange", () => worker.state === "installed" && offer(worker));
    });
    navigator.serviceWorker.addEventListener("controllerchange", () => updating && location.reload());
    // An installed app can stay open for days, so look again when it comes back.
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) reg.update().catch(() => {});
    });
  });
}
