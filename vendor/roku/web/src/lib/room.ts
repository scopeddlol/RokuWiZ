import { useEffect } from "react";
import { lightRgb, rgbToHueChroma } from "./color";
import { syncThemeColor } from "./hooks";
import { useLights, type Light } from "./lights";

const DEFAULT = { "--hue": "195", "--chroma": "0.1", "--glow-a": "oklch(0.62 0.12 195)", "--glow-b": "oklch(0.62 0.12 195)", "--lit": "0.35" };

/** The light's hue at a brightness that shows on a dark or a pale page. */
const glow = (light: Light) => {
  const { hue, chroma } = rgbToHueChroma(lightRgb(light));
  return `oklch(0.62 ${(chroma * 1.35).toFixed(3)} ${hue})`;
};

/** Tints the interface with the colour of the lights that are on right now. */
export function useRoomLight() {
  const { data } = useLights();
  const lit = (data?.lights ?? []).filter((l) => l.on && l.online).sort((a, b) => b.brightness - a.brightness);
  let vars: Record<string, string> = DEFAULT;
  if (lit.length) {
    const { hue, chroma } = rgbToHueChroma(lightRgb(lit[0]));
    vars = {
      "--hue": String(hue),
      "--chroma": String(chroma),
      "--glow-a": glow(lit[0]),
      "--glow-b": glow(lit[1] ?? lit[0]),
      "--lit": String(0.3 + 0.7 * (lit[0].brightness / 100)),
    };
  }
  const key = JSON.stringify(vars);
  useEffect(() => {
    const root = document.documentElement.style;
    for (const [name, value] of Object.entries(JSON.parse(key) as Record<string, string>)) root.setProperty(name, value);
    syncThemeColor();
    // theme.js reads this before first paint on the next launch.
    const id = setTimeout(() => localStorage.setItem("goku:room", key), 500);
    return () => clearTimeout(id);
  }, [key]);
}
