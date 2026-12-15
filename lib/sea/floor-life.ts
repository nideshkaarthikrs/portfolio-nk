/**
 * Who lives on the seabed, and what they do: pure and seeded, like swim.ts.
 *
 * Positions are in floor space: css px on the painted seabed, which the page
 * scrolls past. On screen, y = floor y - scroll * parallax.
 */
import { density, layout, type Coral } from "./reef";
import { rng } from "./swim";

export type DwellerKind = "crab" | "seahorse" | "octopus" | "eels" | "clam" | "starfish";

export type Dweller = {
  kind: DwellerKind;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  /** Which way it faces, radians. */
  a: number;
  size: number;
  /** 0..1: which of its colours. */
  hue: number;
  seed: number;
  /** Gait or sway. */
  ph: number;
  /** 0 calm .. 1 alarmed. */
  alarm: number;
  /** Seconds before it can take fright again. */
  tired: number;
  state: "rest" | "move" | "flee";
  clock: number;
  /** When resting, for how long. */
  wait: number;
  toX: number;
  toY: number;
  dice: number;
};

export type Puff = { x: number; y: number; age: number; size: number };
export type Floor = { dwellers: Dweller[]; puffs: Puff[]; corals: Coral[]; bands: number; seed: number; scale: number };
export type FloorWorld = { t: number; top: number; H: number; W: number; stir: { x: number; y: number; age: number } | null };

const BAND = 320;
/** How far one keeps from the next of its kind, px. */
const APART: Record<DwellerKind, number> = { crab: 460, seahorse: 520, octopus: 900, eels: 700, clam: 620, starfish: 420 };
const SIZE: Record<DwellerKind, number> = { crab: 54, seahorse: 64, octopus: 96, eels: 110, clam: 72, starfish: 46 };
/** How long an ink puff lasts, seconds. */
export const INK = 1.2;
const HIDE = 2.5;
const REST = 4;
const REACH = 110;

const TAU = Math.PI * 2;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const roll = (d: Dweller) => {
  d.dice = (d.dice * 16807) % 2147483647;
  return d.dice / 2147483647;
};

const isPhone = (W: number) => W < 700;

export function createFloor(W: number, H: number, vh: number, seed = 33): Floor {
  const scale = isPhone(W) ? 0.85 : Math.min(1.45, Math.max(1, W / 1100));
  const f: Floor = { dwellers: [], puffs: [], corals: layout(W, H), bands: 0, seed, scale };
  open(f, W, vh);
  growFloor(f, W, H);
  return f;
}

/** The page got longer: populate the new sand, leave everyone else alone. */
export function growFloor(f: Floor, W: number, H: number) {
  f.corals = layout(W, H);
  for (; (f.bands + 1) * BAND <= H; f.bands++) settle(f, W, f.bands);
}

function add(f: Floor, kind: DwellerKind, x: number, y: number, r: () => number) {
  const a = kind === "crab" ? (r() - 0.5) * 1.2 : kind === "seahorse" ? (r() < 0.5 ? 0 : Math.PI) : r() * TAU;
  const size = SIZE[kind] * f.scale * (0.88 + 0.24 * r());
  f.dwellers.push({
    kind, x, y, homeX: x, homeY: y, a, size, hue: r(), seed: Math.floor(r() * 1e6), ph: r() * TAU,
    alarm: 0, tired: 0, state: "rest", clock: 0, wait: 1 + 4 * r(), toX: x, toY: y, dice: 1 + Math.floor(r() * 1e6),
  });
}

/** Clear sand from here to the nearest coral's rim, and to the neighbours. */
function room(f: Floor, x: number, y: number) {
  let coral = Infinity, centre = Infinity, other = Infinity;
  for (const c of f.corals) {
    const d = Math.hypot(c.x - x, c.y - y);
    centre = Math.min(centre, d);
    coral = Math.min(coral, d - c.r * 0.75);
  }
  for (const d of f.dwellers) other = Math.min(other, Math.hypot(d.homeX - x, d.homeY - y) - d.size * 0.5);
  return { coral, centre, other };
}

/** The first screen always has these three, in the open water beside the words. */
function open(f: Floor, W: number, vh: number) {
  const r = rng(f.seed);
  const phone = isPhone(W);
  for (const kind of ["crab", "seahorse", "clam"] as const) {
    let best = -Infinity, bx = 0, by = 0;
    for (let i = 0; i < 80; i++) {
      const x = W * (phone ? 0.12 + 0.76 * r() : 0.57 + 0.36 * r());
      const y = vh * (phone ? 0.64 + 0.3 * r() : 0.2 + 0.68 * r());
      const { coral, other } = room(f, x, y);
      const score = Math.min(coral, 50) + Math.min(other, phone ? 110 : 260);
      if (score > best) [best, bx, by] = [score, x, y];
    }
    add(f, kind, bx, by, r);
  }
}

function settle(f: Floor, W: number, band: number) {
  const r = rng(f.seed + 1 + band * 7919);
  const y0 = band * BAND;
  const n = isPhone(W) ? 1 + Math.floor(r() * 2) : 2 + Math.floor(r() * 3);
  // Deeper down the page is later in the day, and octopuses come out at night.
  const late = band > 4;
  for (let i = 0; i < n; i++) {
    for (let go = 0; go < 24; go++) {
      const pick = r();
      const kind: DwellerKind =
        pick < 0.22 ? "crab" : pick < 0.42 ? "starfish" : pick < 0.56 ? "seahorse" : pick < 0.69 ? "clam" : pick < 0.85 ? "eels" : late || pick > 0.92 ? "octopus" : "starfish";
      let x = W * (0.03 + 0.94 * r()), y = y0 + BAND * r();
      const at = r(), side = r() < 0.5 ? -1 : 1;
      if (kind === "seahorse" || kind === "octopus") {
        // Both need something to hold on to, or hide by.
        const homes = f.corals.filter((c) => c.y >= y0 && c.y < y0 + BAND && c.x > 24 && c.x < W - 24 && (kind === "octopus" ? c.kind === "rock" : c.kind === "grass" || c.kind === "fan"));
        if (!homes.length) continue;
        const c = homes[Math.floor(at * homes.length)];
        x = kind === "octopus" ? c.x + side * c.r * 0.5 : c.x + side * 10;
        y = c.y + (kind === "octopus" ? c.r * 0.35 : -12);
      } else if (at > density(x / W)) continue;
      // Variety: no two of a kind close enough to be seen side by side.
      if (f.dwellers.some((d) => d.kind === kind && Math.hypot(d.homeX - x, d.homeY - y) < APART[kind])) continue;
      const free = room(f, x, y);
      if (free.other < 70 * f.scale) continue;
      if (kind === "eels" && (free.centre < 66 || free.coral < 34)) continue;
      if (kind === "clam" && free.coral < 10) continue;
      add(f, kind, x, y, r);
      break;
    }
  }
}

export function stepFloor(f: Floor, w: FloorWorld, dt: number) {
  for (let i = f.puffs.length - 1; i >= 0; i--) if ((f.puffs[i].age += dt) > INK) f.puffs.splice(i, 1);

  for (const d of f.dwellers) {
    if (d.y < w.top - 300 || d.y > w.top + w.H + 300) continue;
    d.clock += dt;
    d.tired = Math.max(0, d.tired - dt);

    const s = w.stir;
    if (s && s.age < 0.2 && d.tired <= 0 && d.state !== "flee" && d.kind !== "starfish" && Math.hypot(s.x - d.x, s.y - d.y) < REACH) startle(f, d, s, w.W);

    if (d.kind === "crab") crab(d, w.W, dt);
    else {
      d.ph += dt;
      if (d.kind === "octopus" && d.state === "flee") jet(d, dt);
      else if (d.kind === "starfish") {
        // So slow you'd have to look away to notice.
        d.x = d.homeX + Math.sin(d.ph * 0.02 + d.seed) * 12;
        d.a += dt * 0.004;
      }
      if (d.state === "flee" && d.clock > HIDE) calm(d);
    }
    const want = d.state === "flee" ? 1 : 0;
    d.alarm += (want - d.alarm) * (1 - Math.exp(-dt * (want ? 11 : 1.7)));
  }
}

function calm(d: Dweller) {
  d.state = "rest";
  d.clock = 0;
  d.wait = 2 + 4 * roll(d);
  d.tired = REST;
}

function startle(f: Floor, d: Dweller, s: { x: number; y: number }, W: number) {
  d.state = "flee";
  d.clock = 0;
  if (d.kind !== "crab" && d.kind !== "octopus") return;
  const end = Math.max(f.bands * BAND, d.y);
  const away = Math.hypot(d.x - s.x, d.y - s.y) < 2 ? roll(d) * TAU : Math.atan2(d.y - s.y, d.x - s.x);
  if (d.kind === "crab") {
    const run = 130 + 70 * roll(d);
    let x = d.x + Math.cos(away) * run;
    // Cornered at the side of the sea: the other way.
    if (x < 30 || x > W - 30) x = d.x - Math.cos(away) * run;
    d.toX = clamp(x, 30, W - 30);
    d.toY = clamp(d.y + Math.sin(away) * run * 0.6, 30, end);
    if (Math.hypot(d.toX - d.x, d.toY - d.y) < 110) d.toX = d.x + (d.x > W / 2 ? -run : run);
    return;
  }
  f.puffs.push({ x: d.x, y: d.y, age: 0, size: d.size });
  let best = Infinity;
  d.toX = clamp(d.x + Math.cos(away) * 200, 40, W - 40);
  d.toY = clamp(d.y + Math.sin(away) * 160, 40, end);
  if (Math.hypot(d.toX - d.x, d.toY - d.y) < 100) d.toX = d.x + (d.x > W / 2 ? -180 : 180);
  for (const c of f.corals) {
    if (c.kind !== "rock" || c.x < 40 || c.x > W - 40) continue;
    const x = c.x + c.r * 0.5, y = c.y + c.r * 0.35, far = Math.hypot(x - d.x, y - d.y);
    if (far > 110 && far < 500 && far < best) [best, d.toX, d.toY] = [far, x, y];
  }
}

/** Crabs walk sideways: the body keeps facing across the way it's going. */
function walk(d: Dweller, speed: number, dt: number) {
  const dx = d.toX - d.x, dy = d.toY - d.y, left = Math.hypot(dx, dy);
  const go = Math.min(left, speed * dt);
  if (left > 0.01) {
    d.x += (dx / left) * go;
    d.y += (dy / left) * go;
    // Face whichever side of that line is nearer to how it already sits.
    const line = Math.atan2(dy, dx);
    const turn = Math.atan2(Math.sin((line - d.a) * 2), Math.cos((line - d.a) * 2)) / 2;
    d.a += turn * Math.min(1, dt * 6);
  }
  d.ph += go / (d.size * 0.11);
  return left - go < 0.5;
}

function crab(d: Dweller, W: number, dt: number) {
  if (d.state === "flee") {
    // Claws up first, then run for it.
    if (d.clock < 0.35) return;
    if (walk(d, 190, dt) && d.clock > 1.2) {
      d.homeX = d.x;
      d.homeY = d.y;
      calm(d);
    }
  } else if (d.state === "move") {
    if (walk(d, 52, dt)) {
      d.state = "rest";
      d.clock = 0;
      d.wait = 2 + 4 * roll(d);
    }
  } else if (d.clock > d.wait) {
    const go = 40 + 80 * roll(d), side = roll(d) < 0.5 ? -1 : 1, a = d.a + (roll(d) - 0.5) * 0.7;
    for (const k of [side, -side]) {
      d.toX = clamp(d.x + Math.cos(a) * go * k, 24, W - 24);
      d.toY = Math.max(d.y + Math.sin(a) * go * k, 24);
      if (Math.hypot(d.toX - d.homeX, d.toY - d.homeY) < 160) break;
      [d.toX, d.toY] = [d.homeX, d.homeY];
    }
    d.state = "move";
    d.clock = 0;
  }
}

/** Off in one long push, gliding to a stop at the next rock. */
function jet(d: Dweller, dt: number) {
  const dx = d.toX - d.x, dy = d.toY - d.y, left = Math.hypot(dx, dy);
  if (left < 1) {
    d.homeX = d.x;
    d.homeY = d.y;
    return;
  }
  const go = Math.min(left, Math.max(left * 2.6, 60) * dt);
  d.x += (dx / left) * go;
  d.y += (dy / left) * go;
  d.a = Math.atan2(dy, dx);
}
