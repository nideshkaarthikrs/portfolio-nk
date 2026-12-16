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
    // Straight between stops: the easing lives in the scroll ramp, so the
    // colour never pauses at a stop and then lurches to the next.
    if (d <= d1) return mix(hex(c0), hex(c1), (d - d0) / (d1 - d0));
  }
  return hex(stops[stops.length - 1][1]);
}

/** The water as seen from above, average tone (caustics play around it). */
export const WATER: Stops = [
  [0, "#8fdcd6"],
  [0.12, "#7fd3cf"],
  [0.24, "#5ab5b8"],
  [0.3, "#3f96a0"],
  [0.35, "#2a7a85"],
  [0.41, "#20666f"],
  [0.5, "#1b5b67"],
  [0.78, "#0b3a46"],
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
export const MUTED = { dark: "#0e353c", light: "#d2eaec" } as const;
export const SIGNAL = { dark: "#03383f", light: "#8ff3ea" } as const;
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

/**
 * Text carries a halo in the opposite tone (the CSS `--inverse`): light
 * behind dark ink, dark behind light ink. Next to its letters, that halo is
 * what the eye reads them against, whatever the sea is doing behind.
 */
export const HALO = { dark: INK.light, light: INK.dark } as const;

/** Which ink reads best on the water at this time of day. */
export function toneAt(day: number): "dark" | "light" {
  const w = waterAt(day);
  return contrast(hex(INK.dark), w) >= contrast(hex(INK.light), w) ? "dark" : "light";
}

/**
 * How deep into the mid-tones the water is: 1 where neither dark nor light
 * text gets full contrast, fading to 0 on either side. The page uses it to
 * lift secondary text to full ink and give text a faint halo.
 */
export function haloAt(day: number) {
  return clamp01(1 - Math.abs(day - 0.32) / 0.11);
}

/** How golden the light is: the sun low over the water, either side of dusk. */
export const warmAt = (day: number) => smooth(1 - Math.abs(day - 0.48) / 0.2);

/**
 * The visitor's own hour sets where the page's day begins. Each watch runs
 * from `from` (hours, their clock) until the next. None starts in the
 * mid-tones, where neither ink reads well.
 */
export const WATCHES: { from: number; start: number }[] = [
  { from: 0, start: 0.86 }, // moonlit
  { from: 5, start: 0.46 }, // sunrise
  { from: 7, start: 0.1 }, // morning
  { from: 10, start: 0 }, // noon
  { from: 15, start: 0.12 }, // afternoon
  { from: 17, start: 0.46 }, // sunset
  { from: 19.5, start: 0.7 }, // evening
  { from: 21, start: 0.86 }, // moonlit
];

export function startAt(hour: number) {
  const h = ((hour % 24) + 24) % 24;
  let start = 0;
  for (const w of WATCHES) if (h >= w.from) start = w.start;
  return start;
}

/** Where the afternoon ends, in screens scrolled: noon to dusk takes this long. */
export const DUSK_AT = 2.2;

/**
 * Scroll to day. `y` is scroll in px, `vh` the viewport height, `max` the
 * scrollable length. Noon holds at the top, the afternoon passes slowly over
 * the hero and the start of the work, then the rest of the page runs from
 * dusk into night. `start` is where the visitor's own clock has the day begin
 * (see `startAt`): whatever the hour, scrolling heads into the night.
 */
export function scrollToDay(y: number, vh: number, max: number, start = 0) {
  return start + (1 - start) * fromNoon(y, vh, max);
}

function fromNoon(y: number, vh: number, max: number) {
  const t = vh > 0 ? y / vh : 0;
  if (t <= DUSK_AT) {
    // An eased ramp whose slope is gentle at both ends: no sudden turn.
    const q = clamp01((t - 0.12) / (DUSK_AT - 0.12));
    return 0.5 * (q * q * q * (q * (q * 6 - 15) + 10));
  }
  const rest = Math.max(max - vh * DUSK_AT, 1);
  return 0.5 + 0.5 * clamp01((y - vh * DUSK_AT) / rest);
}

/**
 * Ease the shown day toward the scrolled one, so even a fast flick turns the
 * light gradually. `dt` in seconds.
 */
export function easeDay(shown: number, target: number, dt: number, tau = 0.9) {
  return shown + (target - shown) * (1 - Math.exp(-dt / tau));
}

/** How far down we've gone: 0 the hero with its walls, 1 open water. */
export function scrollToDepth(y: number, vh: number) {
  return vh > 0 ? smooth(y / (vh * 1.1)) : 0;
}
