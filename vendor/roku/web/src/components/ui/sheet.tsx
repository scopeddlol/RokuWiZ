import { X } from "lucide-react";
import * as React from "react";
import { Drawer } from "vaul";
import { useIsDesktop } from "@/lib/hooks";
import { cn } from "@/lib/utils";

type SheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
};

/** A side panel on desktop, a swipe-to-dismiss bottom drawer on phones. */
export function Sheet({ open, onOpenChange, title, description, children, footer, wide }: SheetProps) {
  const desktop = useIsDesktop();
  return (
    <Drawer.Root
      key={String(desktop)}
      open={open}
      onOpenChange={onOpenChange}
      direction={desktop ? "right" : "bottom"}
      handleOnly={desktop}
      repositionInputs={false}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/55" />
        <Drawer.Content
          className={cn(
            "fixed z-50 flex flex-col bg-surface-solid text-foreground focus:outline-none",
            desktop
              ? cn("inset-y-3 right-3 w-full rounded-[28px]", wide ? "max-w-2xl" : "max-w-md")
              : "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[28px]",
          )}
          style={desktop ? ({ "--initial-transform": "calc(100% + 12px)" } as React.CSSProperties) : undefined}
        >
          {!desktop && <div className="mx-auto mt-3 h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/35" />}
          <div className="flex items-start justify-between gap-4 px-5 pb-4 pt-5 sm:px-6">
            <div className="space-y-1">
              <Drawer.Title className="text-xl font-semibold tracking-tight">{title}</Drawer.Title>
              <Drawer.Description className={description ? "text-sm text-muted-foreground" : "sr-only"}>
                {description ?? title}
              </Drawer.Description>
            </div>
            <Drawer.Close aria-label="Close" className="-mr-2 -mt-1.5 flex size-11 shrink-0 items-center justify-center rounded-2xl text-muted-foreground hover:bg-key hover:text-foreground">
              <X className="size-5" />
            </Drawer.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 sm:px-6">{children}</div>
          {footer ? <div className="pb-safe px-5 pt-3 sm:px-6">{footer}</div> : !desktop && <div className="pb-safe" />}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
