import { Power, Tv } from "lucide-react";
import { AppIcon } from "@/components/app-icon";
import { Button } from "@/components/ui/button";
import { useCommand, useStatus, type Status } from "@/lib/api";
import { useNow } from "@/lib/hooks";
import { useUI } from "@/lib/ui";
import { formatTime } from "@/lib/utils";
import { shortName } from "./apps";
import { PlayKey } from "./playback";

export function NowPlaying() {
  const { data, isPending, isError, dataUpdatedAt } = useStatus();
  const open = useUI((s) => s.open);
  const cmd = useCommand();

  // The page-wide notice already explains a missing server.
  if (isError) return null;
  if (isPending) return <Message title="Looking for your TV" text="This takes a moment." />;
  if (!data.configured) {
    return (
      <Message title="Connect your TV" text="GoKu can find Roku TVs on your network.">
        <Button onClick={() => open("settings")}>Find my TV</Button>
      </Message>
    );
  }
  const name = data.device?.name || "Roku TV";
  if (!data.reachable) {
    return (
      <Message title={`${data.device?.name || "Your TV"} isn't responding`} text={`Check that it has power and is on your network at ${data.tv_ip}.`}>
        <Button variant="secondary" onClick={() => open("settings")}>TV settings</Button>
      </Message>
    );
  }
  if (data.device?.power !== "PowerOn") {
    return (
      <Message title={`${name} is off`} text="Ready when you are.">
        <Button onClick={() => cmd.key("PowerOn")}><Power />Turn on</Button>
      </Message>
    );
  }
  return <Playing key={data.app?.id} status={data} updatedAt={dataUpdatedAt} />;
}

function Message({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <section className="rise flex flex-wrap items-center gap-4">
      <Tv className="size-8 shrink-0 text-muted-foreground" strokeWidth={1.6} />
      <div className="min-w-0 flex-1 basis-44">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
      {children && <div className="w-full sm:w-auto [&>button]:w-full">{children}</div>}
    </section>
  );
}

const STATE: Record<string, string> = { play: "Playing", pause: "Paused", buffer: "Loading", startup: "Starting", stop: "Stopped" };

function Playing({ status, updatedAt }: { status: Status; updatedAt: number }) {
  const app = status.app!;
  const player = status.player!;
  const home = !app.id;
  const name = home ? "Home screen" : shortName(app.name || "Unknown app");
  const state = home ? undefined : STATE[player.state ?? ""];

  return (
    <section className="rise" aria-label="Now playing">
      <div className="flex items-center gap-4">
        <AppIcon
          id={app.id ?? ""}
          name={home ? "Roku" : name}
          className="size-16 shrink-0 rounded-2xl bg-key"
          logoClassName="size-9"
        />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-2xl font-semibold tracking-tight">{name}</h2>
          <p className="truncate text-sm text-muted-foreground">
            {[state, status.device?.name || "Roku TV", app.screensaver && "screensaver"].filter(Boolean).join(" · ")}
          </p>
        </div>
        {state && <PlayKey className="-mr-3 size-14 shrink-0" />}
      </div>
      {state && player.position_ms != null && !!player.duration_ms && (
        <Position position={player.position_ms} duration={player.duration_ms} playing={player.state === "play"} updatedAt={updatedAt} />
      )}
    </section>
  );
}

function Position({ position, duration, playing, updatedAt }: { position: number; duration: number; playing: boolean; updatedAt: number }) {
  const now = useNow(playing);
  const current = Math.min(duration, position + (playing ? Math.max(0, now - updatedAt) : 0));
  return (
    <div className="flex items-center mt-4 gap-3 text-xs tabular-nums text-muted-foreground">
      <span>{formatTime(current)}</span>
      <div className="h-0.5 flex-1 overflow-hidden rounded-full bg-foreground/15">
        <div
          key={updatedAt}
          className="progress h-full rounded-full bg-accent"
          style={{
            animationDuration: `${duration}ms`,
            animationDelay: `-${position}ms`,
            animationPlayState: playing ? "running" : "paused",
          }}
        />
      </div>
      <span>{formatTime(duration)}</span>
    </div>
  );
}
