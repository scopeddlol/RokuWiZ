import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDownUp, GripVertical, RotateCcw } from "lucide-react";
import { MODULE_BY_ID } from "@/modules/registry";
import { usePrefs, type Zone } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Sheet } from "./ui/sheet";
import { Switch } from "./ui/switch";

const ZONES: { zone: Zone; title: string; hint: string }[] = [
  { zone: "remote", title: "Remote", hint: "Left column on a computer, Remote tab on a phone" },
  { zone: "dashboard", title: "Home", hint: "Right column on a computer, Home tab on a phone" },
];

export function CustomizeSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const resetLayout = usePrefs((s) => s.resetLayout);

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Customize"
      description="Show, hide and reorder what you use. Saved on this device."
      footer={
        <Button variant="ghost" className="w-full" onClick={resetLayout}>
          <RotateCcw />
          Reset to default layout
        </Button>
      }
    >
      <div className="space-y-6">
        {ZONES.map((z) => (
          <ZoneList key={z.zone} {...z} />
        ))}
      </div>
    </Sheet>
  );
}

function ZoneList({ zone, title, hint }: { zone: Zone; title: string; hint: string }) {
  const ids = usePrefs((s) => s.layout[zone]);
  const setLayout = usePrefs((s) => s.setLayout);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const layout = usePrefs.getState().layout;
    const list = layout[zone];
    const next = arrayMove(list, list.indexOf(String(active.id)), list.indexOf(String(over.id)));
    setLayout({ ...layout, [zone]: next });
  }

  return (
    <div>
      <div className="mb-2 px-1">
        <div className="text-[17px] font-semibold tracking-tight">{title}</div>
        <div className="text-[13px] text-muted-foreground">{hint}</div>
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis, restrictToParentElement]}
        onDragEnd={onDragEnd}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ul className="space-y-1.5">
            {ids.map((id) => (
              <Row key={id} id={id} zone={zone} />
            ))}
            {ids.length === 0 && (
              <li className="rounded-2xl border border-dashed p-4 text-center text-[13px] text-muted-foreground">
                Nothing here
              </li>
            )}
          </ul>
        </SortableContext>
      </DndContext>
    </div>
  );
}

function Row({ id, zone }: { id: string; zone: Zone }) {
  const mod = MODULE_BY_ID[id];
  const visible = usePrefs((s) => !s.hidden.includes(id));
  const toggle = usePrefs((s) => s.toggleModule);
  const move = usePrefs((s) => s.moveModule);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id });
  if (!mod) return null;
  const Icon = mod.icon;
  const other: Zone = zone === "remote" ? "dashboard" : "remote";

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-center gap-2 rounded-[20px] bg-key p-1.5 pr-3 transition-shadow",
        isDragging && "relative z-10 shadow-2xl ring-2 ring-accent",
        !visible && "text-muted-foreground",
      )}
    >
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Reorder ${mod.title}`}
        className="flex h-11 w-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted-foreground active:cursor-grabbing"
      >
        <GripVertical className="size-4" />
      </button>
      <Icon className="size-5 shrink-0 text-accent" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold">{mod.title}</div>
        <div className="truncate text-[13px] text-muted-foreground">{mod.description}</div>
      </div>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => move(id, other)}
        title={`Move to ${other === "remote" ? "Remote" : "Home"}`}
        aria-label={`Move ${mod.title} to ${other === "remote" ? "Remote" : "Home"}`}
      >
        <ArrowDownUp />
      </Button>
      <Switch checked={visible} onChange={() => toggle(id)} label={`Show ${mod.title}`} />
    </li>
  );
}
