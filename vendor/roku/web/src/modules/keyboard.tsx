import { Delete, Search, SendHorizontal } from "lucide-react";
import { useState } from "react";
import { ModuleCard } from "@/components/module-card";
import { RemoteKey } from "@/components/remote-key";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { toast } from "@/lib/toast";

export function Keyboard() {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text || sending) return;
    setSending(true);
    try {
      await api.text(text);
      setText("");
    } catch (err) {
      toast.error("Couldn't type on the TV", { description: (err as Error).message });
    } finally {
      setSending(false);
    }
  }

  return (
    <ModuleCard>
      <form onSubmit={send} className="flex items-center gap-1">
        <div className="relative min-w-0 flex-1">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Type on the TV"
            placeholder="Type on TV"
            maxLength={200}
            autoComplete="off"
            autoCapitalize="none"
            enterKeyHint="send"
            className="h-12 rounded-full pl-5 pr-12"
          />
          {text && (
            <Button type="submit" size="icon" className="absolute right-1 top-1 size-10 rounded-full" disabled={sending} aria-label="Send text">
              <SendHorizontal />
            </Button>
          )}
        </div>
        <RemoteKey ecpKey="Search" label="Search on the TV" className="w-12 shrink-0"><Search /></RemoteKey>
        <RemoteKey ecpKey="Backspace" label="Delete a letter on the TV" className="w-12 shrink-0"><Delete /></RemoteKey>
      </form>
    </ModuleCard>
  );
}
