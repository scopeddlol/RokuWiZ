import { useUI } from "@/lib/ui";
import { AutomationsSheet } from "./automations-sheet";
import { CustomizeSheet } from "./customize-sheet";
import { LightSheet } from "./light-sheet";
import { SettingsSheet } from "./settings-sheet";

/** Everything that slides over the page, loaded after the first screen. */
export default function Panels() {
  const panel = useUI((s) => s.panel);
  const open = useUI((s) => s.open);
  const props = (name: typeof panel) => ({
    open: panel === name,
    onOpenChange: (o: boolean) => open(o ? name : null),
  });
  return (
    <>
      <SettingsSheet {...props("settings")} />
      <CustomizeSheet {...props("customize")} />
      <AutomationsSheet {...props("automations")} />
      <LightSheet {...props("light")} />
    </>
  );
}
