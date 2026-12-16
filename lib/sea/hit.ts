/**
 * Who is under a finger: everyone in view, where they're drawn on screen, and
 * which of them a point touches. Pure, like the rest of the sea.
 */
import { SPINE, TILT, type Pod } from "./dolphins";
import type { DwellerKind, Floor } from "./floor-life";
import type { Animal, Kind } from "./swim";
import { heightOf } from "./swimmers";

export type Creature = Kind | DwellerKind | "dolphin";
export type Spot = { x: number; y: number; r: number };
export type Seen = {
  kind: Creature;
  /** The animal itself, to know it again next frame. */
  who: object;
  /** x, y pairs along the body, nose first, css px on screen. */
  line: number[];
  /** How far from that line still counts as touching it. */
  r: number;
};

/** Half a fingertip: even the smallest fish is this easy to tap. */
const FINGER = 22;

/** Everyone who can be seen, nearest the surface first. `top` is the floor y at the top of the screen. */
export function inView(animals: Animal[], pod: Pod, floor: Floor | null, top: number, W: number, H: number, night: number): Seen[] {
  const out: Seen[] = [];
  const add = (kind: Creature, who: object, line: number[], r: number) => {
    for (let i = 0; i < line.length; i += 2)
      if (line[i] > 0 && line[i] < W && line[i + 1] > 0 && line[i + 1] < H) return void out.push({ kind, who, line, r: Math.max(r, FINGER) });
  };
  for (const d of pod.dolphins) {
    const line: number[] = [];
    for (let i = 0; i < SPINE * 3; i += 3) line.push(d.spine[i], d.spine[i + 1] - d.spine[i + 2] * TILT);
    add("dolphin", d, line, d.len * 0.13);
  }
  for (const f of [...animals].sort((a, b) => a.z - b.z)) {
    if (f.nocturnal && night < 0.3) continue;
    // A jellyfish hangs down from its bell.
    const up = heightOf(f) * TILT - (f.kind === "jelly" ? f.len * 0.42 : 0), line: number[] = [];
    for (let i = 0; i < f.spine.length; i += 2) line.push(f.spine[i], f.spine[i + 1] - up);
    add(f.kind, f, line, f.len * (f.kind === "ray" ? 0.4 : f.kind === "turtle" ? 0.34 : 0.2));
  }
  for (const d of floor?.dwellers ?? []) add(d.kind, d, [d.x, d.y - top - d.size * 0.1], d.size * 0.45);
  return out;
}

function distance(line: number[], x: number, y: number) {
  let best = Math.hypot(line[0] - x, line[1] - y);
  for (let i = 2; i < line.length; i += 2) {
    const ax = line[i - 2], ay = line[i - 1], bx = line[i] - ax, by = line[i + 1] - ay;
    const t = Math.min(1, Math.max(0, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by || 1)));
    best = Math.min(best, Math.hypot(ax + bx * t - x, ay + by * t - y));
  }
  return best;
}

/** Who a point touches: whoever it's most squarely on, or nobody. */
export function touched(seen: Seen[], x: number, y: number): Seen | null {
  let best: Seen | null = null, least = 1;
  for (const s of seen) {
    const d = distance(s.line, x, y) / s.r;
    if (d < least) [best, least] = [s, d];
  }
  return best;
}

/** The middle of an animal, and a ring that goes round it. */
export function spotOf(s: Seen): Spot {
  const n = s.line.length, half = (n / 2 - 1) / 2, a = 2 * Math.floor(half), b = 2 * Math.ceil(half);
  return { x: (s.line[a] + s.line[b]) / 2, y: (s.line[a + 1] + s.line[b + 1]) / 2, r: Math.max(Math.hypot(s.line[n - 2] - s.line[0], s.line[n - 1] - s.line[1]) / 2 + 12, s.r + 8) };
}

/** The one of a kind nearest the middle of the screen. */
export function nearestOf(seen: Seen[], kind: Creature, W: number, H: number): Seen | null {
  let best: Seen | null = null, least = Infinity;
  for (const s of seen) {
    if (s.kind !== kind) continue;
    const { x, y } = spotOf(s), d = Math.hypot(x - W / 2, y - H / 2);
    if (d < least) [best, least] = [s, d];
  }
  return best;
}
