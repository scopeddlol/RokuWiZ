import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useWizSettings, wizRequest } from "@/lib/wiz";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export function LightSettings() {
  const query = useWizSettings();
  const qc = useQueryClient();
  const [ip, setIp] = useState("");
  const busy = useIsMutating({ mutationKey: ["wiz"] }) > 0;
  useEffect(() => { if (query.data) setIp(query.data.ip); }, [query.data?.ip]);
  const save = useMutation({
    mutationKey: ["wiz"],
    mutationFn: async () => {
      await qc.cancelQueries({ queryKey: ["wiz-light"] });
      return wizRequest<{ ip: string }>("/api/settings", { ip: ip.trim() });
    },
    onSuccess: data => {
      qc.setQueryData(["wiz-settings"], data);
      qc.removeQueries({ queryKey: ["wiz-light"] });
      toast.success("Light address saved", { description: "The panel will read the light at this address." });
    },
    onError: (e: Error) => toast.error("Could not save light address", { description: e.message }),
  });
  return (
    <section className="space-y-3">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Your WiZ light</h3>
      <form className="space-y-2" onSubmit={e => { e.preventDefault(); if (!busy) save.mutate(); }}>
        <label className="text-sm" htmlFor="wiz-address">Light IP address</label>
        <div className="flex flex-wrap gap-2">
          <Input id="wiz-address" className="min-w-40 flex-1" value={ip} onChange={e => setIp(e.target.value)} placeholder="192.168.1.203" inputMode="decimal" autoComplete="off" required disabled={busy} />
          <Button type="submit" disabled={busy || !ip.trim()}>{save.isPending ? "Saving…" : "Save address"}</Button>
        </div>
        <p className="text-xs text-muted-foreground">Use a private IPv4 address. Saved even while offline; saving never changes the light’s power or color.</p>
        <p className="text-sm" role="status">{save.error?.message || (save.isSuccess ? "Address saved." : query.error?.message || (query.isPending ? "Loading saved address…" : ""))}</p>
      </form>
      {query.isError && <Button variant="outline" size="sm" onClick={() => query.refetch()}>Reload address</Button>}
    </section>
  );
}
