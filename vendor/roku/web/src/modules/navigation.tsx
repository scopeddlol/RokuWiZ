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
        style={{ background: `radial-gradient(circle at ${light}, var(--accent), transparent 46%)` }}
      />
      <Icon className={cn("absolute size-8 text-foreground/75 group-data-held:text-accent-foreground", pos)} />
    </button>
  );
}

export function Navigation() {
  const ok = useHoldKey("Select");
  return (
    <ModuleCard>
      <div className="grid grid-cols-3 gap-2.5">
        <RemoteKey ecpKey="Back" label="Back"><ArrowLeft /></RemoteKey>
        <RemoteKey ecpKey="Home" label="Home"><House /></RemoteKey>
        <RemoteKey ecpKey="Info" label="Options (*)"><Asterisk /></RemoteKey>
      </div>
      {/* A lit rim around the pad, in the colour of the room. */}
      <div
        className="relative mx-auto mt-4 aspect-square w-[min(100%,18.5rem,42dvh)] rounded-full bg-key"
        style={{ boxShadow: "0 0 0 2px var(--accent), 0 0 34px -6px var(--accent), inset 0 0 28px -14px var(--accent)" }}
      >
        {WEDGES.map((wedge) => <Wedge key={wedge.key} wedge={wedge} />)}
        <button
          type="button"
          aria-label="OK"
          {...ok}
          className="absolute inset-[30%] touch-none rounded-full bg-accent text-xl font-bold text-accent-foreground shadow-[0_0_0_8px_var(--surface-solid)] transition-transform data-held:scale-90"
        >
          OK
        </button>
      </div>
    </ModuleCard>
  );
}
