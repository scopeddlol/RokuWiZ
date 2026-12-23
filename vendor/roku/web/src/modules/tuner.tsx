import { ChevronDown, ChevronUp, RadioTower } from "lucide-react";
import { ModuleCard } from "@/components/module-card";
import { HoldKey, RemoteKey } from "@/components/remote-key";

export function Tuner() {
  return (
    <ModuleCard title="Live TV">
      <div className="grid grid-cols-3 gap-2.5">
        <HoldKey ecpKey="ChannelDown" label="Channel down"><ChevronDown />Ch</HoldKey>
        <RemoteKey ecpKey="InputTuner" label="Antenna / Live TV"><RadioTower /></RemoteKey>
        <HoldKey ecpKey="ChannelUp" label="Channel up"><ChevronUp />Ch</HoldKey>
      </div>
    </ModuleCard>
  );
}
