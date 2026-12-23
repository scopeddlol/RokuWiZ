import { Power, Volume1, Volume2, VolumeX } from "lucide-react";
import { ModuleCard } from "@/components/module-card";
import { HoldKey, RemoteKey } from "@/components/remote-key";

export function PowerVolume() {
  return (
    <ModuleCard>
      <div className="grid grid-cols-4 gap-2.5">
        <RemoteKey ecpKey="Power" label="Power" tone="danger"><Power /></RemoteKey>
        <RemoteKey ecpKey="VolumeMute" label="Mute"><VolumeX /></RemoteKey>
        <HoldKey ecpKey="VolumeDown" label="Volume down"><Volume1 /></HoldKey>
        <HoldKey ecpKey="VolumeUp" label="Volume up"><Volume2 /></HoldKey>
      </div>
    </ModuleCard>
  );
}
