import { Check, Loader2 } from "lucide-react";
import { useState } from "react";
import { MacroIcon } from "@/components/macro-icon";
import { ModuleCard } from "@/components/module-card";
import { Button } from "@/components/ui/button";
import { api, useMacros, type Macro } from "@/lib/api";
import { toast } from "@/lib/toast";
import { useUI } from "@/lib/ui";
import { haptic } from "@/lib/utils";

export function describeSteps(macro: Macro) {
  const ms = macro.steps.reduce((t, s) => t + (s.type === "delay" ? Number(s.value) : 150), 0);
  const n = macro.steps.length;
  return `${n} step${n === 1 ? "" : "s"}${ms >= 1000 ? ` · ${(ms / 1000).toFixed(1)}s` : ""}`;
}

export function Automations() {
  const { data: macros, isPending } = useMacros();
  const open = useUI((s) => s.open);
  const [running, setRunning] = useState<Record<string, "run" | "done">>({});

  async function run(macro: Macro) {
    haptic(15);
    setRunning((r) => ({ ...r, [macro.name]: "run" }));
    try {
      await api.runMacro(macro.name);
      setRunning((r) => ({ ...r, [macro.name]: "done" }));
      setTimeout(() => setRunning(({ [macro.name]: _, ...rest }) => rest), 1400);
    } catch (e) {
      setRunning(({ [macro.name]: _, ...rest }) => rest);
      toast.error(`"${macro.name}" failed`, { description: (e as Error).message });
    }
  }

  return (
    <ModuleCard title="Automations" action={<Button size="sm" variant="ghost" onClick={() => open("automations")}>Edit</Button>}>
      {isPending ? (
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-16 rounded-[20px] bg-key/60" />)}
        </div>
      ) : !macros?.length ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <p className="text-sm text-muted-foreground">Turn on the TV and open an app with one tap.</p>
          <Button variant="secondary" onClick={() => open("automations")}>Create one</Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          {macros.map((macro) => {
            const state = running[macro.name];
            return (
              <button
                key={macro.name}
                type="button"
                disabled={state === "run"}
                onClick={() => run(macro)}
                className="key flex min-w-0 items-center gap-3 rounded-[20px] p-3 text-left"
              >
                <span className="flex size-10 shrink-0 items-center justify-center text-accent">
                  {state === "run" ? (
                    <Loader2 className="size-6 animate-spin" />
                  ) : state === "done" ? (
                    <Check className="rise size-6 text-success" />
                  ) : (
                    <MacroIcon icon={macro.icon} className="size-6" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{macro.name}</span>
                  <span className="block truncate text-[13px] text-muted-foreground">{describeSteps(macro)}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </ModuleCard>
  );
}
