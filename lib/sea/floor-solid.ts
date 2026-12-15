/**
 * The seabed's residents in the round: bodies built afresh each frame from
 * how each animal is holding itself, so legs step, arms curl and the seahorse
 * really turns away. Units are hundredths of the animal's size.
 */
import { clamp, TAU } from "./brush";
import type { Dweller, Floor } from "./floor-life";
import { clearSolid, sculptor, type Ink, type Sculptor, type Solid } from "./solid";
import { rng } from "./swim";

const ink = (h: string): Ink => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Ink;
const mix = (a: Ink, b: Ink, t: number): Ink => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const num = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const choose = <T,>(list: T[], h: number) => list[Math.min(list.length - 1, Math.floor(h * list.length))];
const BLACK: Ink = [0.03, 0.025, 0.045];
const PALE: Ink = [1, 0.93, 0.82];
const DEEP: Ink = [0.1, 0.05, 0.1];

// ---- crab -------------------------------------------------------------------
const CRABS = ["#ee3f24", "#ff6f1f", "#d92a52"].map(ink);

function crab(m: Sculptor, d: Dweller) {
  const col = choose(CRABS, d.hue), dark = mix(col, DEEP, 0.4), light = mix(col, PALE, 0.5);
  const up = d.alarm, busy = d.state === "rest" ? 1 - up : 0;
  // The shell: wide, domed, pointed at the sides, grooved down the middle.
  m.finish(0.75);
  const rim = (h: number) => {
    const c = Math.cos(h), s = Math.sin(h);
    return [c * (25 + 4 * Math.abs(c) ** 6), s * (s > 0 ? 16.5 : 14) * (1 - 0.2 * c * c) + (s > 0 ? 0.7 * Math.cos(h * 14) : 0)];
  };
  m.sheet(
    9,
    32,
    (u, v) => {
      const [x, y] = rim(v * TAU), r = Math.sin((u * Math.PI) / 2);
      const px = x * r, py = y * r;
      const groove = 1.7 * Math.exp(-(((Math.abs(px) - 8) / 2.4) ** 2)) * smooth(0.95, 0.4, r);
      return [px, py, 7 + 12 * Math.cos((u * Math.PI) / 2) ** 0.75 - groove];
    },
    (u, v) => {
      const spot = Math.sin(u * 21 + 2) * Math.sin(v * TAU * 5) > 0.72 ? 0.55 : 0;
      return mix(mix(light, col, smooth(0, 0.55, u)), spot ? PALE : dark, spot || smooth(0.75, 1, u) * 0.7);
    },
    true,
  );
  m.blob(0, 0, 7, 24, 14, 5, mix(PALE, col, 0.35));
  // Legs: four a side, stepping in alternate fours. Knees high, feet down.
  m.finish(0.45);
  for (const s of [1, -1])
    for (let i = 0; i < 4; i++) {
      const beat = d.ph + i * Math.PI + (s > 0 ? 0 : 1.2);
      const step = Math.sin(beat), lift = Math.max(0, Math.cos(beat)) * (d.state === "rest" ? 0 : 1);
      const y = 7 - i * 5.4, splay = (1.3 - i) * 7;
      const kx = s * (33 + step * 2.5), ky = y + splay * 0.55, fx = s * (48 + step * 5 - i * 1.5), fy = y + splay * 1.5;
      m.tube(
        [s * 17, y * 0.8, 8, s * 25, y + splay * 0.3, 14, kx, ky, 17 + lift * 3, (kx * 2 + fx) / 3 + s, (ky * 2 + fy) / 3, 12 + lift * 5, fx - s * 2, fy, 3.5 + lift * 7, fx, fy, 0.3 + lift * 7],
        [2.6, 3.3, 2.6, 2.5, 1.5, 0.4],
        (u) => (u > 0.35 && u < 0.45 ? light : u > 0.8 ? mix(dark, BLACK, 0.4) : mix(col, dark, u * 0.5)),
        7,
      );
    }
  // Arms and claws, held in front; at rest it picks at the sand with each in turn.
  for (const s of [1, -1]) {
    const dab = busy * Math.max(0, Math.sin(d.clock * 3.1 + (s > 0 ? 0 : Math.PI)));
    const ex = s * (27 + up * 5), ey = 17 + up * 3, ez = 11 + up * 9;
    const hx = s * (19 + up * 11 - dab * 2), hy = 26 + up * 5, hz = 8 + up * 22 - dab * 4;
    m.finish(0.5);
    m.tube([s * 15, 9, 8, ex, ey, ez, hx, hy, hz], [3, 4.2, 3.6], mix(col, dark, 0.25), 8);
    m.finish(0.85);
    // Pointing down the screen at rest, up and out when raised.
    const gape = clamp(up * 0.9 + 0.25 + 0.2 * Math.sin(d.clock * 2.2 + s), 0, 1);
    const fx = s * num(-0.35, 0.45, up), fy = num(0.95, 0.55, up), fz = num(-0.2, 0.85, up), fl = Math.hypot(fx, fy, fz);
    const f: Ink = [fx / fl, fy / fl, fz / fl];
    const w = (along: number, out: number, rise = 0): Ink => [hx + f[0] * along + s * f[1] * out, hy + f[1] * along - s * f[0] * out, hz + f[2] * along + rise];
    m.tube([...w(-1, 0), ...w(3, 0.6), ...w(8, 0.8), ...w(12, 0.3)], [3, 6, 6.4, 4.2], (_, __, n) => mix(dark, light, 0.5 + 0.4 * n), 10);
    const tip = (u: number) => (u > 0.7 ? mix(PALE, [1, 1, 1], 0.4) : mix(col, light, 0.25));
    m.tube([...w(9, 3), ...w(15, 4.4 + gape * 2.5), ...w(20, 3.4 + gape * 2.5), ...w(23.5, 0.8 + gape * 2)], [3.4, 2.9, 1.9, 0.4], tip, 8);
    m.tube([...w(9, -2.6), ...w(14, -3.6 - gape * 3), ...w(18.5, -2.6 - gape * 3), ...w(21.5, -0.5 - gape * 2)], [2.8, 2.3, 1.5, 0.4], tip, 8);
  }
  // Eyes on stalks.
  for (const s of [1, -1]) {
    const x = s * 6.5, z = 19 + up * 3;
    m.finish(0.4);
    m.tube([s * 5, 12.5, 11, x, 16, z], [1.7, 1.4], col, 6);
    m.finish(1);
    m.blob(x, 16.5, z + 1.6, 2.6, 2.6, 2.9, BLACK, 0, 6, 8);
  }
}

// ---- octopus ----------------------------------------------------------------
function octopus(m: Sculptor, d: Dweller, t: number) {
  const run = d.state === "flee" ? d.alarm * smooth(1.6, 0.5, d.clock) : 0;
  const flush = clamp(0.62 + 0.3 * Math.sin(t * 0.22 + d.seed) + d.alarm * 0.8, 0, 1);
  const base = mix(ink("#d08a54"), ink(d.hue > 0.6 ? "#b0357f" : "#ee4a2a"), flush);
  const dark = mix(base, DEEP, 0.45), pale = mix(base, PALE, 0.62);
  const lift = run * 16;
  m.finish(0.55);
  const q = rng(d.seed + 5);
  for (let i = 0; i < 8; i++) {
    // Spread and curling at rest; streaming behind on the run.
    let a = Math.PI + (i - 3.5) * num(0.66, 0.13, run);
    let x = -4 + Math.cos(a) * 5, y = Math.sin(a) * 8;
    const long = (3.5 + q() * 1.1) * (1 + run * 0.2), twist = (q() - 0.5) * 2.2, beat = t * (0.5 + q() * 0.4) + i * 1.9;
    const pts = [-2, Math.sin(a) * 3, 9 + lift, x, y, 8.5 + lift], radii = [5, 6];
    const n = 16;
    for (let k = 1; k <= n; k++) {
      const u = k / n;
      a += (Math.sin(beat - k * 0.35) * 0.12 + twist * 0.46 * u * u) * (1 - run) + Math.sin(t * 9 - k * 0.6) * 0.05 * run;
      x += Math.cos(a) * long;
      y += Math.sin(a) * long;
      const r = 5.6 * (1 - u) ** 0.8 + 0.5;
      // Resting on the sand, with a part of each arm idly raised.
      const idle = Math.max(0, Math.sin(beat * 0.8 - u * 4)) * 7 * u * (1 - run);
      pts.push(x, y, r + idle + lift * (1 - u * 0.5) + (1 - u) ** 2 * 3);
      radii.push(r);
    }
    m.tube(pts, radii, (u, v, n2) => {
      // Pale underneath, where the suckers are, with a row of them showing.
      const under = smooth(0.1, -0.45, n2);
      const sucker = n2 < 0.12 && n2 > -0.5 && Math.sin(u * 70) > 0.1 ? 0.35 : 0;
      return mix(mix(base, dark, 0.22 * Math.max(0, Math.sin(u * 34 + i))), pale, clamp(under * 0.75 + sucker, 0, 1));
    }, 9);
  }
  // Head and mantle, breathing.
  const breath = 1 + 0.05 * Math.sin(t * 1.7 + d.seed) + run * 0.07 * Math.sin(t * 11);
  const skin = (u: number, v: number, n: number): Ink => {
    const patch = Math.sin(u * 9 + d.seed) * Math.sin(v * 11 + 1) + Math.sin(u * 17 + v * 13);
    return mix(mix(dark, base, smooth(-0.7, 0.35, n)), patch > 0.9 ? pale : dark, patch > 0.9 ? 0.45 : patch < -0.9 ? 0.35 : 0);
  };
  m.finish(0.8);
  m.blob(-2, 0, 11 + lift, 12, 11.5, 9, skin);
  m.blob(17 + run * 5, 0, 15 + lift, 20 * (1 + run * 0.22), 14.5 * breath * (1 - run * 0.18), 13 * breath * (1 - run * 0.12), skin, 0, 12, 18);
  for (const s of [1, -1]) {
    m.finish(0.6);
    m.blob(-5, s * 7.6, 17 + lift, 4.8, 4.2, 4.6, mix(base, dark, 0.3));
    m.finish(1);
    m.blob(-5.4, s * 9.2, 18.4 + lift, 3.4, 2.8, 3.2, ink("#ffdf8a"), 0, 6, 10);
    m.blob(-5.6, s * 10.6, 19.1 + lift, 2.5, 1.5, 1.1 + d.alarm, BLACK, 0, 6, 8);
  }
}

// ---- seahorse ---------------------------------------------------------------
const HORSES = ["#ffc21a", "#ff5f92", "#9a6bff"].map(ink);
// Its line, nape to tail tip: out in front, up, how thick. The tail curls
// round the weed it's holding.
const HORSE: Ink[] = [
  [-1, 122, 6.4], [-6, 113, 6], [-6, 102, 7.6], [-1, 90, 10.6], [2, 77, 12], [0, 63, 10], [-5, 50, 7.2], [-8, 37, 5.6],
  [-7, 25, 4.5], [-2, 16, 3.7], [5, 14, 3.1], [8, 19, 2.6], [6, 24, 2.1], [2, 23, 1.6], [2, 20, 1],
];
const LINE: Ink[] = [];
for (let i = 0; i < HORSE.length - 1; i++)
  for (let k = 0; k < 5; k++) {
    const p = [HORSE[Math.max(i - 1, 0)], HORSE[i], HORSE[i + 1], HORSE[Math.min(i + 2, HORSE.length - 1)]], t = k / 5;
    LINE.push(
      [0, 1, 2].map((n) => 0.5 * (2 * p[1][n] + (p[2][n] - p[0][n]) * t + (2 * p[0][n] - 5 * p[1][n] + 4 * p[2][n] - p[3][n]) * t * t + (3 * p[1][n] - p[0][n] - 3 * p[2][n] + p[3][n]) * t * t * t)) as Ink,
    );
  }

function weed(m: Sculptor, d: Dweller, t: number, sway: number) {
  const r = rng(d.seed), greens = [ink("#2f9a44"), ink("#6cc24a")];
  m.finish(0.25);
  for (let i = 0; i < 7; i++) {
    const x = i ? (r() - 0.5) * 30 : 1, y = i ? (r() - 0.5) * 16 : 0, tall = i ? 44 + r() * 56 : 84;
    const lean = (r() - 0.5) * 18, push = sway * tall * 0.9 + Math.sin(t * 0.8 + i) * tall * 0.05, col = greens[r() > 0.5 ? 1 : 0];
    const pts: number[] = [], radii: number[] = [];
    for (let k = 0; k <= 6; k++) {
      const u = k / 6;
      pts.push(x + lean * u + push * u * u, y, tall * u);
      radii.push(1.9 * (1 - u * 0.75));
    }
    m.tube(pts, radii, (u) => mix(mix(col, DEEP, 0.35), col, u), 5);
  }
}

function seahorse(m: Sculptor, d: Dweller, t: number) {
  const col = choose(HORSES, d.hue), dark = mix(col, DEEP, 0.4), light = mix(col, PALE, 0.55);
  const sway = Math.sin(t * 0.9 + d.seed) * 0.07 + Math.sin(t * 0.37 + d.seed * 2) * 0.05;
  const k = d.size / 100;
  m.place(d.x, d.y, k, 0);
  weed(m, d, t, sway);
  // It faces across the screen, a touch toward us, and turns right round to hide.
  const way = Math.cos(d.a) < 0 ? Math.PI - 0.35 : 0.35;
  m.place(d.x, d.y, k, way + smooth(0.1, 0.9, d.alarm) * Math.PI * (way > 1 ? 1 : -1));
  const tuck = d.alarm * 0.1, bend = (x: number, z: number): [number, number] => [x + sway * z * 0.75, z * (1 - tuck)];
  const pts: number[] = [], radii: number[] = [];
  LINE.forEach(([x, z, r], i) => {
    const [bx, bz] = bend(x, z);
    pts.push(bx, 0, bz);
    // Bony rings all the way down.
    radii.push(r * (i % 2 ? 1.05 : 0.93));
  });
  m.finish(0.55);
  m.tube(pts, radii, (u) => {
    const ring = Math.round(u * (LINE.length - 1)) % 2;
    return mix(ring ? light : col, dark, ring ? 0 : 0.22);
  }, 12);
  const at = (x: number, y: number, z: number): Ink => {
    const [bx, bz] = bend(x, z);
    return [bx, y, bz];
  };
  // Head, snout and crown.
  const head = at(5, 0, 125);
  m.blob(...head, 10, 7.2, 8, (_, __, n) => mix(col, light, n * 0.5 + 0.3));
  m.tube([...at(11, 0, 124), ...at(19, 0, 121), ...at(27, 0, 118), ...at(30, 0, 117)], [4, 2.7, 2.6, 3.6], (u) => mix(col, light, u * 0.6), 9);
  for (const [x, z, lx] of [[-3, 131, -3], [1.5, 133.5, -0.5], [6, 132.5, 2]]) m.tube([...at(x, 0, z - 2), ...at(x + lx, 0, z + 7)], [2.2, 0.4], dark, 6);
  // Spines down its back.
  for (let i = 8; i < 44; i += 4) {
    const [x, z, r] = LINE[i], [x2, z2] = LINE[i + 1], l = Math.hypot(x2 - x, z2 - z) || 1, nx = (z2 - z) / l, nz = -(x2 - x) / l;
    m.tube([...at(x + nx * r * 0.8, 0, z + nz * r * 0.8), ...at(x + nx * (r + 3.4), 0, z + nz * (r + 3.4))], [1.7, 0.3], dark, 5);
  }
  // The fin on its back never stops.
  m.finish(0.3);
  m.sheet(
    4,
    10,
    (u, v) => at(-8 - u * 14 * Math.sin(Math.PI * clamp(v * 0.9 + 0.05, 0, 1)) ** 0.5, Math.sin(t * 17 + v * 9) * 2.2 * u, 86 - v * 24),
    (u, v) => mix(light, Math.sin(v * 40) > 0 ? col : PALE, 0.3 + u * 0.3),
  );
  for (const s of [1, -1]) {
    m.finish(0.6);
    m.blob(...at(7, s * 5.6, 126.5), 3.8, 2.6, 3.8, PALE, 0, 6, 10);
    m.finish(1);
    m.blob(...at(7.8, s * 7.4, 126.8), 2.3, 1.4, 2.3, BLACK, 0, 6, 8);
  }
}

// ---- garden eels --------------------------------------------------------------
function eels(m: Sculptor, d: Dweller, t: number) {
  const r = rng(d.seed), banded = d.hue > 0.55;
  const skin = banded ? ink("#ff8a1f") : ink("#ffcf3a"), mark = banded ? ink("#fff4dc") : ink("#4a3526");
  for (let i = 0; i < 7; i++) {
    const x = ((i % 4) - 1.5) * 25 + (i > 3 ? 12 : 0) + (r() - 0.5) * 12, y = (i > 3 ? 20 : -12) + (r() - 0.5) * 14;
    const tall = 46 + r() * 30, ph = r() * TAU, shy = r();
    // Each has its own little mound and hole.
    m.finish(0.05);
    m.sheet(4, 12, (u, v) => {
      const w = 3.2 + u * 6, z = 2.6 * Math.sin(Math.PI * Math.min(u * 0.9 + 0.1, 1));
      return [x + Math.cos(v * TAU) * w, y + Math.sin(v * TAU) * w, z];
    }, (u) => mix(ink("#c9ab78"), ink("#fff2d0"), u), true);
    m.blob(x, y, 0.6, 3.6, 3.6, 0.8, [0.12, 0.08, 0.05], 0, 4, 10);
    // Down fast, all together; up again one by one.
    const h = tall * (1 - smooth(0.12 + shy * 0.12, 0.5 + shy * 0.3, d.alarm));
    if (h < 4) continue;
    const pts: number[] = [], radii: number[] = [], n = 20;
    for (let k = 0; k <= n; k++) {
      const u = k / n, over = Math.max(0, u - 0.8);
      const s = Math.sin(t * 1.1 + ph - u * 2.4) * 6 * u + Math.sin(t * 0.43 + d.seed) * 7 * u * u;
      // The top leans into the current, looking for food.
      pts.push(x + s + over * 46, y + Math.cos(t * 0.8 + ph - u * 2) * 3 * u, h * (u - over * 0.7));
      radii.push(k === n ? 1.5 : 2.9);
    }
    m.finish(0.6);
    m.tube(pts, radii, (u, v) => {
      const on = banded ? Math.sin(u * 40) > 0.2 : Math.sin(u * 42) * Math.sin(v * TAU * 2 + u * 20) > 0.25;
      return on ? mark : skin;
    }, 9);
    const e = n * 3;
    m.finish(1);
    for (const s of [1, -1]) m.blob(pts[e] - 1.6, pts[e + 1] + s * 2, pts[e + 2] + 1.2, 1.1, 0.8, 1.1, BLACK, 0, 5, 7);
  }
}

// ---- giant clam ---------------------------------------------------------------
const CLAMS = [["#1466ff", "#17d4f0", "#5b2be0"], ["#7a2bf0", "#e05cff", "#2a3ce8"], ["#00a88f", "#7dffb8", "#0b62d8"]].map((c) => c.map(ink));
/** Five deep folds along each lip. */
const fold = (u: number, depth: number) => 1 + depth * Math.cos(u * Math.PI * 10);
const arch = (u: number, p: number) => Math.sin(Math.PI * clamp(u, 0, 1)) ** p;

function clam(m: Sculptor, d: Dweller, t: number) {
  const [deep, bright, rim] = choose(CLAMS, d.hue);
  const open = (0.8 + 0.2 * Math.sin(t * 0.55 + d.seed)) * (1 - smooth(0.05, 0.6, d.alarm));
  const shell = ink("#efe0c0"), old = ink("#8f7452");
  for (const s of [1, -1]) {
    m.finish(0.3);
    // One valve: from the lip, bulging out, down to the sand.
    m.sheet(
      40,
      7,
      (u, v) => {
        const x = -48 + 96 * u, up = Math.sin(v * Math.PI * 0.5);
        const lip = (3 + open * 12) * arch(u, 0.5) * fold(u, 0.2 + open * 0.1);
        const y = num(lip, 27 * arch(u, 0.5) * fold(u, 0.12), Math.sin(Math.min(v * 1.5, 1) * Math.PI * 0.5)) * (v > 0.75 ? 1 - (v - 0.75) * 0.5 : 1);
        return [x * (1 - 0.1 * v * v), s * y, (26 + 4 * Math.cos(u * Math.PI * 10)) * arch(u, 0.35) * (1 - up ** 2.2)];
      },
      (u, v) => mix(mix(shell, old, smooth(0.2, 1, v) * 0.75), old, (0.5 - 0.5 * Math.cos(u * Math.PI * 10 + Math.PI)) * 0.4 + (Math.sin(v * 24) > 0.5 ? 0.18 : 0)),
    );
    // The soft lips: bright, rippling, spilling over the edge when it's open.
    const inner = (u: number) => (0.8 + 5 * open) * arch(u, 0.8);
    const outer = (u: number) => (2 + 19 * open) * arch(u, 0.5) * fold(u, 0.22) + Math.sin(u * 26 + t * 1.3 + s) * 0.9 * open;
    m.finish(0.9, 0.5 * (0.25 + 0.75 * open));
    m.sheet(
      44,
      7,
      (u, v) => {
        const a = inner(u), b = Math.max(outer(u), a + 0.5), top = 24 * arch(u, 0.35);
        return [-44 + 88 * u, s * num(a, b, v), top - 5 + Math.sin(Math.min(v * 1.25, 1) * Math.PI * 0.62) * (5 + 4 * open) + 1.6 * Math.cos(u * Math.PI * 10) * v];
      },
      (u, v) => {
        const c = v < 0.5 ? mix(deep, bright, smooth(0.15, 0.5, v) * 0.7) : mix(mix(deep, bright, 0.7), rim, smooth(0.72, 1, v));
        const spark = Math.round(u * 44) % 3 === 0 && v > 0.3 && v < 0.75 ? 0.35 + 0.35 * Math.sin(t * 1.6 + u * 60) : 0;
        return mix(c, [0.9, 1, 1], spark);
      },
    );
  }
  // The dark between them.
  m.finish(0.1);
  m.sheet(20, 3, (u, v) => [-42 + 84 * u, (v * 2 - 1) * (1.5 + 6 * open) * arch(u, 0.7), 16 * arch(u, 0.4)], [0.05, 0.02, 0.1]);
}

// ---- starfish -----------------------------------------------------------------
const STARS = ["#ff7a1a", "#f0337e", "#2f62ff", "#ffb01f"].map(ink);

function starfish(m: Sculptor, d: Dweller, t: number) {
  const col = choose(STARS, d.hue), dark = mix(col, DEEP, 0.4), pale = mix(col, PALE, 0.7);
  const tips = [0, 1, 2, 3, 4].map((i) => Math.sin(t * 0.3 + i * 2 + d.seed) * 0.09);
  m.finish(0.35);
  // Five plump arms that meet in a raised middle.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU, pts: number[] = [], radii: number[] = [];
    for (let k = 0; k <= 9; k++) {
      const u = k / 9, b = a + tips[i] * u * u * 2, r = 46 * u;
      pts.push(Math.cos(b) * r, Math.sin(b) * r, 5.4 * (1 - u * 0.75));
      radii.push(k === 9 ? 1.6 : 10.5 * (1 - u) ** 0.75 + 2.6);
    }
    m.tube(pts, radii, (_, __, n) => mix(dark, col, smooth(-0.3, 0.7, n)), 12);
  }
  m.blob(0, 0, 6, 15, 15, 10, (_, __, n) => mix(dark, mix(col, pale, 0.18), smooth(-0.2, 0.9, n)), 0, 7, 16);
  // Rows of pale bumps along the ridges.
  m.finish(0.5);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    for (let k = 1; k < 9; k++) {
      const u = k / 9, b = a + tips[i] * u * u * 2, r = 46 * u, high = 5.4 * (1 - u * 0.75) + 10.5 * (1 - u) ** 0.75 + 2.6;
      const w = 1.9 - u;
      m.blob(Math.cos(b) * r, Math.sin(b) * r, high + (k < 3 ? 0.6 : -0.1), w, w, w, pale, 0, 3, 6);
      if (k > 1 && k < 6)
        for (const s of [1, -1]) {
          const off = (10.5 * (1 - u) ** 0.75 + 2.6) * 0.62;
          m.blob(Math.cos(b) * r - Math.sin(b) * off * s, Math.sin(b) * r + Math.cos(b) * off * s, high * 0.8, 1, 1, 1, pale, 0, 3, 5);
        }
    }
  }
}

/** Build everyone in view, in floor space. `top` is the floor y at the top of the screen. */
export function sculptFloor(s: Solid, f: Floor, top: number, H: number, t: number) {
  clearSolid(s);
  const m = sculptor(s);
  for (const d of f.dwellers) {
    if (d.y < top - d.size || d.y > top + H + d.size * 1.4) continue;
    m.place(d.x, d.y, d.size / 100, d.kind === "clam" ? ((d.a % 1) - 0.5) * 0.9 : d.a);
    if (d.kind === "crab") crab(m, d);
    else if (d.kind === "octopus") octopus(m, d, t);
    else if (d.kind === "seahorse") seahorse(m, d, t);
    else if (d.kind === "eels") {
      m.place(d.x, d.y, d.size / 100, 0);
      eels(m, d, t);
    } else if (d.kind === "clam") clam(m, d, t);
    else starfish(m, d, t);
  }
}
