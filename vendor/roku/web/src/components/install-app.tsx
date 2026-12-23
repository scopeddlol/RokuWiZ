import { Download, Share } from "lucide-react";
import { install, isInstalled, isIOS, useInstall } from "@/lib/pwa";
import { Button } from "./ui/button";

/** Says only what works on this device and this address. */
export function InstallApp() {
  const prompt = useInstall((s) => s.prompt);
  if (isInstalled()) return <p className="text-sm text-muted-foreground">You're using the installed app.</p>;
  if (prompt) return <Button className="w-full" onClick={() => void install()}><Download />Install GoKu</Button>;
  if (isIOS()) {
    return (
      <p className="text-sm text-muted-foreground">
        In Safari, tap <Share className="mx-0.5 inline size-4 -translate-y-0.5 text-foreground" aria-label="Share" /> and then{" "}
        <strong className="text-foreground">Add to Home Screen</strong>.
      </p>
    );
  }
  if (!isSecureContext) {
    return (
      <p className="text-sm text-muted-foreground">
        Your browser installs apps only from a secure address. Open GoKu through one that starts with https:// to install it here.
      </p>
    );
  }
  return (
    <p className="text-sm text-muted-foreground">
      Open your browser's menu and choose <strong className="text-foreground">Install app</strong> or{" "}
      <strong className="text-foreground">Add to Home screen</strong>.
    </p>
  );
}
