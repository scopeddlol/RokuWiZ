import type { Light } from "./lights";

export type RGB = { r: number; g: number; b: number };

export const TEMP_MIN = 2000;
export const TEMP_MAX = 9000;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Approximate colour of a white light at `k` kelvin (Tanner Helland's fit). */
export function kelvinToRgb(k: number): RGB {
  const t = clamp(k, 1000, 12000) / 100;
  const channel = (v: number) => Math.round(clamp(v, 0, 255));
  return {
    r: channel(t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332),
    g: channel(t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755),
    b: channel(t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04),
  };
}

export const lightRgb = (light: Pick<Light, "color" | "temp">): RGB =>
  light.color ?? kelvinToRgb(light.temp ?? 2700);

export const css = ({ r, g, b }: RGB) => `rgb(${r} ${g} ${b})`;

/** Hue 0..360 and saturation 0..1, at full value: what a colour wheel shows. */
export function rgbToHs({ r, g, b }: RGB) {
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (!max || !d) return { h: 0, s: 0 };
  const h = max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d;
  return { h: (h * 60 + 360) % 360, s: d / max };
}

export function hsToRgb(h: number, s: number): RGB {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return { r: channel(5), g: channel(3), b: channel(1) };
}

/** Perceptual hue and chroma, used to tint the interface like the light. */
export function rgbToHueChroma({ r, g, b }: RGB) {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122 * lr + 0.5363 * lg + 0.0815 * lb);
  const m = Math.cbrt(0.2119 * lr + 0.6807 * lg + 0.1074 * lb);
  const s = Math.cbrt(0.0883 * lr + 0.2817 * lg + 0.63 * lb);
  const a = 1.978 * l - 2.4286 * m + 0.4506 * s;
  const bb = 0.0259 * l + 0.7828 * m - 0.8087 * s;
  return {
    hue: Math.round((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360,
    chroma: Math.round(clamp(Math.hypot(a, bb), 0.015, 0.14) * 1000) / 1000,
  };
}

/** CSS variables that give an element one light's colour (see `.lamp`). */
export function lampVars(light: Pick<Light, "color" | "temp">) {
  const { hue, chroma } = rgbToHueChroma(lightRgb(light));
  return { "--lh": hue, "--lc": chroma } as React.CSSProperties;
}
