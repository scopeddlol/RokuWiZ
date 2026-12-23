import { ArrowLeft, Asterisk, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, House } from "lucide-react";
import { ModuleCard } from "@/components/module-card";
import { RemoteKey, useHoldKey } from "@/components/remote-key";
import { cn } from "@/lib/utils";

// Each arrow owns a quarter of the ring, cut on the diagonals like a real remote.
const WEDGES = [
  { key: "Up", Icon: ChevronUp, clip: "polygon(0 0, 100% 0, 50% 50%)", pos: "top-[8%] left-1/2 -translate-x-1/2", light: "50% 0%" },
  { key: "Right", Icon: ChevronRight, clip: "polygon(100% 0, 100% 100%, 50% 50%)", pos: "right-[8%] top-1/2 -translate-y-1/2", light: "100% 50%" },
  { key: "Down", Icon: ChevronDown, clip: "polygon(0 100%, 100% 100%, 50% 50%)", pos: "bottom-[8%] left-1/2 -translate-x-1/2", light: "50% 100%" },
  { key: "Left", Icon: ChevronLeft, clip: "polygon(0 0, 0 100%, 50% 50%)", pos: "left-[8%] top-1/2 -translate-y-1/2", light: "0% 50%" },
];

function Wedge({ wedge: { key, Icon, clip, pos, light } }: { wedge: (typeof WEDGES)[number] }) {
  const hold = useHoldKey(key);
  return (
    <button type="button" aria-label={key} {...hold} style={{ clipPath: clip }} className="group absolute inset-0 touch-none rounded-full">
      <span
        aria-hidden
        className="absolute inset-0 rounded-full opacity-0 transition-opacity duration-300 group-data-held:opacity-100 group-data-held:duration-0"
        style={{ background: `radial-gradient(circle at ${light}, color-mix(in oklab, var(--accent) 45%, transparent), transparent 50%)` }}
      />
      <Icon strokeWidth={1.6} className={cn("absolute size-6 text-foreground/70", pos)} />
    </button>
  );
}

export function Navigation() {
  const ok = useHoldKey("Select");
  return (
    <ModuleCard>
      <div className="key-row">
        <RemoteKey ecpKey="Back" label="Back"><ArrowLeft /></RemoteKey>
        <RemoteKey ecpKey="Home" label="Home"><House /></RemoteKey>
        <RemoteKey ecpKey="Info" label="Options (*)"><Asterisk /></RemoteKey>
      </div>
      <div className="relative mx-auto mt-5 aspect-square w-[min(100%,17.5rem,42dvh)] rounded-full bg-key">
        {WEDGES.map((wedge) => <Wedge key={wedge.key} wedge={wedge} />)}
        <button
          type="button"
          aria-label="OK"
          {...ok}
          className="absolute inset-[31%] touch-none rounded-full bg-background text-base font-medium transition-[transform,background-color] data-held:scale-95 data-held:bg-key-hover"
        >
          OK
        </button>
      </div>
    </ModuleCard>
  );
}
