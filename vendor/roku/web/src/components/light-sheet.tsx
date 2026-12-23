import { LightEditor } from "@/modules/light-editor";
import { Sheet } from "./ui/sheet";

export function LightSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Light color">
      <LightEditor />
    </Sheet>
  );
}
