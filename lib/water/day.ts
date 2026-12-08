/**
 * The day: one number from 0 (midday) to 1 (night) that every colour on the
 * site follows. Scroll drives it. Everything here is pure so it can be tested.
 */

export type RGB = [number, number, number];

export const hex = (h: string): RGB => {
  const n = parseInt(h.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export const toHex = (c: RGB) =>
  "#" + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

type Stops = [number, string][];

function along(stops: Stops, day: number): RGB {
  const d = clamp01(day);
  for (let i = 1; i < stops.length; i++) {
    const [d1, c1] = stops[i];
    const [d0, c0] = stops[i - 1];
    if (d <= d1) return mix(hex(c0), hex(c1), smooth((d - d0) / (d1 - d0)));
  }
  return hex(stops[stops.length - 1][1]);
}

/** The water as seen from above, average tone (caustics play around it). */
export const WATER: Stops = [
  [0, "#8fdcd6"],
  [0.34, "#74cfcd"],
  [0.5, "#1d5f6b"],
  [0.75, "#0b3a46"],
  [1, "#04202a"],
];

/** The floor's graph paper, before the water tints it. */
export const FLOOR: Stops = [
  [0, "#eef8f6"],
  [0.5, "#9ccfd0"],
  [1, "#0f4652"],
];

/** Light from below the surface: sun at noon, pool lights at night. */
export const LIGHT: Stops = [
  [0, "#fffbe8"],
  [0.5, "#ffd9a8"],
  [1, "#3fe3d8"],
];

export const INK = { dark: "#05252b", light: "#eaf7f7" } as const;
export const MUTED = { dark: "#1c4a52", light: "#b8dade" } as const;
export const ACCENT = "#ff6a3d";

export const waterAt = (day: number) => along(WATER, day);
export const floorAt = (day: number) => along(FLOOR, day);
export const lightAt = (day: number) => along(LIGHT, day);

/** WCAG relative luminance and contrast. */
export function luminance([r, g, b]: RGB) {
  const f = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function contrast(a: RGB, b: RGB) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Which ink reads best on the water at this time of day. */
export function toneAt(day: number): "dark" | "light" {
  const w = waterAt(day);
  return contrast(hex(INK.dark), w) >= contrast(hex(INK.light), w) ? "dark" : "light";
}

/**
 * Scroll to day. `y` is scroll in px, `vh` the viewport height, `max` the
 * scrollable length. The hero stays at noon, the light turns while the hero
 * leaves, then the rest of the page runs from dusk into night.
 */
export function scrollToDay(y: number, vh: number, max: number) {
  const heroT = vh > 0 ? y / vh : 0;
  if (heroT <= 1) return 0.5 * smooth((heroT - 0.3) / 0.7);
  const rest = Math.max(max - vh, 1);
  return 0.5 + 0.5 * clamp01((y - vh) / rest);
}

/** How far down we've gone: 0 the hero with its walls, 1 open water. */
export function scrollToDepth(y: number, vh: number) {
  return vh > 0 ? smooth(y / (vh * 1.1)) : 0;
}
