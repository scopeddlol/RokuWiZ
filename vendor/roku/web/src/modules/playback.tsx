import { FastForward, Pause, Play, Rewind, RotateCcw } from "lucide-react";
import { ModuleCard } from "@/components/module-card";
import { RemoteKey } from "@/components/remote-key";
import { useStatus, type Status } from "@/lib/api";

const isPlaying = (s: Status) => s.player?.state === "play";

export function PlayKey({ className }: { className?: string }) {
  const { data: playing } = useStatus(isPlaying);
  return (
    <RemoteKey ecpKey="Play" label={playing ? "Pause" : "Play"} tone="primary" className={className}>
      {playing ? <Pause className="fill-current" /> : <Play className="fill-current" />}
    </RemoteKey>
  );
}

export function Playback() {
  return (
    <ModuleCard>
      <div className="grid grid-cols-4 gap-2.5">
        <RemoteKey ecpKey="InstantReplay" label="Instant replay"><RotateCcw /></RemoteKey>
        <RemoteKey ecpKey="Rev" label="Rewind"><Rewind /></RemoteKey>
        <PlayKey />
        <RemoteKey ecpKey="Fwd" label="Fast forward"><FastForward /></RemoteKey>
      </div>
    </ModuleCard>
  );
}
