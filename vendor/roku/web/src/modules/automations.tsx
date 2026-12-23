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
    <ModuleCard title="Automations" action={<Button size="sm" variant="ghost" className="-mr-3" onClick={() => open("automations")}>Edit</Button>}>
      {isPending ? (
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-14 rounded-2xl bg-key/60" />)}
        </div>
      ) : !macros?.length ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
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
                className="key flex min-w-0 items-center gap-3 h-14 rounded-2xl px-4 text-left"
              >
                <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground">
                  {state === "run" ? (
                    <Loader2 className="size-5 animate-spin" />
                  ) : state === "done" ? (
                    <Check className="rise size-5 text-success" />
                  ) : (
                    <MacroIcon icon={macro.icon} className="size-5" />
                  )}
                </span>
                <span className="min-w-0 truncate text-sm font-medium">{macro.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </ModuleCard>
  );
}
