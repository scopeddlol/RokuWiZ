import { Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { AppIcon } from "@/components/app-icon";
import { ModuleCard } from "@/components/module-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApps, useCommand, useConfigured, useStatus } from "@/lib/api";
import { cn } from "@/lib/utils";

const COLLAPSED = 12;

/** "Plex - Free Movies & TV" -> "Plex": Roku names carry store taglines. */
export const shortName = (name: string) => name.split(/ [-–:|] /)[0];

export function Apps() {
  const configured = useConfigured();
  const { data: activeId } = useStatus((s) => s.app?.id ?? null);
  const { data: apps } = useApps(configured);
  const cmd = useCommand();
  const [query, setQuery] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const channels = useMemo(() => (apps ?? []).filter((a) => a.type !== "tvin"), [apps]);
  const filtered = query ? channels.filter((a) => a.name.toLowerCase().includes(query.toLowerCase())) : channels;
  const visible = expanded || query ? filtered : filtered.slice(0, COLLAPSED);

  return (
    <ModuleCard
      title="Apps"
      action={
        apps && (
          <div className="flex min-w-0 items-center gap-1">
            {query !== null && (
              <Input
                autoFocus
                type="search"
                aria-label="Find an app"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setQuery(null)}
                placeholder="Find an app"
                className="rise h-10 max-w-52"
              />
            )}
            <Button
              size="icon"
              variant="ghost"
              aria-label={query !== null ? "Close search" : "Find an app"}
              onClick={() => setQuery(query === null ? "" : null)}
            >
              {query !== null ? <X /> : <Search />}
            </Button>
          </div>
        )
      }
    >
      {!apps ? (
        <p className="px-1 text-sm text-muted-foreground">
          {configured ? "Your apps appear here when the TV answers." : "Connect your TV in Settings to see its apps."}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-x-2.5 gap-y-3.5 sm:grid-cols-[repeat(auto-fill,minmax(92px,1fr))]">
            {visible.map((app) => (
              <button key={app.id} type="button" onClick={() => cmd.launch(app.id)} className="group min-w-0 text-center">
                <AppIcon
                  id={app.id}
                  name={app.name}
                  className={cn("key aspect-[4/3] w-full rounded-[18px] group-active:scale-95", app.id === activeId && "ring-2 ring-accent")}
                />
                <span className={cn("mt-1.5 block truncate text-[13px]", app.id === activeId ? "font-semibold" : "text-muted-foreground")}>
                  {shortName(app.name)}
                </span>
              </button>
            ))}
          </div>
          {!query && filtered.length > COLLAPSED && (
            <Button variant="secondary" className="mt-4 w-full" onClick={() => setExpanded(!expanded)}>
              {expanded ? "Show fewer" : `Show all ${filtered.length} apps`}
            </Button>
          )}
          {query && !filtered.length && (
            <p className="py-6 text-center text-sm text-muted-foreground">No app is called "{query}".</p>
          )}
        </>
      )}
    </ModuleCard>
  );
}
