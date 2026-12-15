/**
 * The swimmers in the round: one body per species, built once and bent along
 * each animal's spine on the graphics card (lib/water/swimmer-pass.ts).
 *
 * A body is 100 long: x runs from the nose (0) to the tail (100), y to the
 * side, z up. Parts that move on their own carry a `Part` and a hinge.
 */
import { createSolid, sculptor, SOLID_STRIDE, type Ink, type Paint, type Sculptor } from "./solid";
import { clamp, rng, TAU, type Kind } from "./swim";

/** What a vertex does besides following the body. */
export const PART = { body: 0, fin: 1, flipper: 2, paddle: 3, wing: 4, fan: 5, bell: 6, trail: 7, spike: 8 } as const;
type Part = keyof typeof PART;

/** position 3, part; normal 3, shine; colour 3, glow; hinge 3, spare. */
export const SWIMMER_STRIDE = 16;

const ink = (h: string): Ink => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Ink;
const mix = (a: Ink, b: Ink, t: number): Ink => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const BLACK: Ink = [0.03, 0.03, 0.05];
const WHITE: Ink = [0.98, 0.97, 0.94];

/** A smooth line through [x, value] points. */
function line(...p: [number, number][]) {
  return (x: number) => {
    let i = 0;
    while (i < p.length - 2 && x > p[i + 1][0]) i++;
    const a = p[Math.max(i - 1, 0)], b = p[i], c = p[i + 1], d = p[Math.min(i + 2, p.length - 1)];
    const w = c[0] - b[0], t = clamp((x - b[0]) / w, 0, 1), t2 = t * t, t3 = t2 * t;
    const m0 = ((c[1] - a[1]) / (c[0] - a[0] || 1)) * w, m1 = ((d[1] - b[1]) / (d[0] - b[0] || 1)) * w;
    return Math.max(0, (2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[1] + (t3 - t2) * m1);
  };
}

type Curve = (x: number) => number;
/** A fish's body: how wide, how high and how deep it is along its length. */
function body(m: Sculptor, from: number, to: number, wide: Curve, high: Curve, deep: Curve, paint: (x: number, up: number, side: number) => Ink, nu = 26, nv = 28) {
  // Points gather at the nose and tail, where it curves most.
  const along = (u: number) => from + (to - from) * (0.35 * u + 0.65 * (0.5 - 0.5 * Math.cos(Math.PI * u)));
  m.sheet(
    nu,
    nv,
    (u, v) => {
      const x = along(u), c = Math.cos(v * TAU);
      return [x, wide(x) * Math.sin(v * TAU), c * (c > 0 ? high(x) : deep(x))];
    },
    (u, v) => paint(along(u), Math.cos(v * TAU), Math.sin(v * TAU)),
    true,
  );
}
/** A flat fin standing on the body's midline, between two edges. */
function blade(m: Sculptor, at: (u: number) => [number, number], tip: (u: number) => [number, number], paint: Paint, nu = 12, nv = 4) {
  m.sheet(
    nu,
    nv,
    (u, v) => {
      const a = at(u), b = tip(u);
      return [a[0] + (b[0] - a[0]) * v, 0, a[1] + (b[1] - a[1]) * v];
    },
    paint,
  );
}
/** A tail fin: root height, length, how far it spreads, and how deep its fork is. */
function tail(m: Sculptor, x: number, root: number, long: number, spread: number, fork: number, paint: Paint, nu = 14) {
  blade(
    m,
    (u) => [x, (1 - 2 * u) * root],
    (u) => {
      const k = 1 - 2 * u;
      return [x + long * (1 - fork * (1 - Math.abs(k) ** 1.6)), spread * Math.sign(k) * Math.abs(k) ** 0.9];
    },
    paint,
    nu,
    5,
  );
}

type Build = (m: Sculptor, part: (p: Part, hinge: Ink, make: () => void) => void) => void;

/** A fin on each side: root, then how far it reaches back, out and down. */
function pair(part: Parameters<Build>[1], m: Sculptor, root: Ink, reach: Ink, wide: number, paint: Paint, kind: Part = "fin") {
  for (const s of [1, -1])
    part(kind, [root[0], root[1] * s, root[2]], () =>
      m.sheet(
        6,
        5,
        (u, v) => {
          const w = (v - 0.5) * wide * Math.sin(Math.PI * clamp(0.16 + u * 0.8, 0, 1)) ** 0.7;
          return [root[0] + reach[0] * u + w * 0.9, s * (root[1] + reach[1] * u - w * 0.25), root[2] + reach[2] * u - w * 0.5];
        },
        paint,
      ),
    );
}
function eyes(m: Sculptor, x: number, y: number, z: number, r: number, iris: Ink) {
  for (const s of [1, -1]) {
    m.finish(0.9);
    m.blob(x, s * y, z, r, r * 0.55, r, iris, 0, 6, 10);
    m.finish(1);
    m.blob(x - r * 0.08, s * (y + r * 0.3), z, r * 0.62, r * 0.42, r * 0.62, BLACK, 0, 6, 8);
  }
}

// ---- the bright little ones ----------------------------------------------------
const anthias: Build = (m, part) => {
  const pink = ink("#ff4f9a"), orange = ink("#ff8a2a"), violet = ink("#a03cff");
  m.finish(0.6);
  body(m, 0, 88, line([0, 1], [12, 6], [32, 8], [60, 5.5], [88, 1.6]), line([0, 1], [14, 11], [34, 15], [60, 10], [88, 3.2]), line([0, 1.5], [14, 9], [36, 14], [60, 9], [88, 3.2]),
    (x, up) => mix(mix(orange, pink, smooth(-0.5, 0.6, up + (x - 40) * 0.012)), violet, smooth(0.75, 1, up) * 0.5), 12, 12);
  m.finish(0.2);
  blade(m, (u) => [26 + u * 48, 13 - u * 6], (u) => [34 + u * 50, 25 - u * 11 + (u < 0.15 ? 8 : 0)], (_, v) => mix(pink, violet, v), 6, 2);
  blade(m, (u) => [52 + u * 24, -10 + u * 4], (u) => [62 + u * 24, -21 + u * 9], orange, 4, 2);
  tail(m, 86, 3, 30, 17, 0.72, (u, v) => mix(pink, orange, v), 8);
  pair(part, m, [28, 7, -2], [14, 11, -5], 9, mix(orange, WHITE, 0.3));
  eyes(m, 11, 4.6, 3, 2.9, ink("#ffd86b"));
};

const tangs = (skin: Ink, mark: Ink | null, fin: Ink, tall: number): Build => (m, part) => {
  const high = line([0, 2], [10, 10 * tall], [30, 17 * tall], [56, 14 * tall], [80, 5], [92, 3]), deep = line([0, 2], [10, 9 * tall], [30, 16 * tall], [56, 13 * tall], [80, 5], [92, 3]);
  const light = mix(skin, WHITE, 0.3);
  m.finish(0.65);
  body(m, 0, 92, line([0, 1.4], [10, 5.5], [30, 8.5], [56, 7], [80, 2.8], [92, 1.4]), high, deep, (x, up) => {
    const z = up * (up > 0 ? high(x) : deep(x)) / tall;
    let c = mix(skin, light, smooth(-0.4, -1, up) * 0.6);
    // The painter's palette on a blue tang: a black sweep round a blue thumb-hole.
    if (mark && x > 15 && x < 86 && z > -5 + (x - 40) * 0.04 && !(Math.hypot((x - 44) / 15, (z - 3.5) / 4.6) < 1)) c = mix(c, mark, smooth(12, 18, x));
    return c;
  }, mark ? 30 : 12, mark ? 28 : 12);
  m.finish(0.25);
  blade(m, (u) => [20 + u * 62, high(20 + u * 62) - 1], (u) => [26 + u * 63, high(20 + u * 62) + 6 + 4 * Math.sin(Math.PI * u)], (_, v) => mix(skin, mark ?? fin, v * 0.6), 8, 2);
  blade(m, (u) => [40 + u * 42, -deep(40 + u * 42) + 1], (u) => [46 + u * 43, -deep(40 + u * 42) - 5 - 3 * Math.sin(Math.PI * u)], (_, v) => mix(skin, mark ?? fin, v * 0.6), 6, 2);
  tail(m, 90, 3.4, 22, 14, 0.35, (u, v) => (mark && Math.abs(u - 0.5) > 0.4 ? mark : mix(fin, WHITE, v * 0.12)), 8);
  pair(part, m, [29, 8, 0], [14, 11, -4], 10, (u) => mix(skin, fin, smooth(0.2, 0.8, u)));
  eyes(m, 12, 5, 4 * tall, 2.5, light);
};

const clown: Build = (m, part) => {
  const orange = ink("#ff6a10"), edge = ink("#1a0d05");
  const high = line([0, 3], [12, 11], [34, 16], [62, 12], [82, 6.5], [92, 5]), deep = line([0, 3], [12, 11], [34, 16], [62, 12], [82, 6.5], [92, 5]);
  // Three white bands edged in black, the middle one bulging forward.
  const band = (x: number, up: number) => Math.min(Math.abs(x - 22 + up * up * 2) - 4.6, Math.abs(x - 51 + (1 - Math.abs(up)) * 5) - 5, Math.abs(x - 84) - 3);
  m.finish(0.6);
  body(m, 0, 92, line([0, 2.4], [12, 8], [34, 11], [62, 8], [92, 2.2]), high, deep, (x, up) => {
    const b = band(x, up);
    return b < 0 ? WHITE : b < 1.8 ? edge : mix(orange, ink("#ff9a3c"), smooth(0, -1, up) * 0.6);
  }, 44, 20);
  m.finish(0.25);
  const hem = (_: number, v: number) => (v > 0.74 ? edge : orange);
  blade(m, (u) => [27 + u * 52, high(27 + u * 52) - 1], (u) => [32 + u * 54, high(27 + u * 52) + 5 + 4 * Math.abs(Math.sin(u * Math.PI * 2))], hem, 12, 5);
  blade(m, (u) => [56 + u * 24, -deep(56 + u * 24) + 1], (u) => [62 + u * 24, -deep(56 + u * 24) - 8 * Math.sin(Math.PI * (0.2 + u * 0.7))], hem, 6, 5);
  tail(m, 90, 5, 20, 12, -0.18, hem, 10);
  pair(part, m, [33, 10.5, -2], [15, 14, -4], 16, (u) => (u > 0.8 ? edge : orange));
  eyes(m, 11, 6.8, 4.5, 2.9, ink("#ffb25e"));
};

const butterfly: Build = (m, part) => {
  const yellow = ink("#ffd400"), dusk = ink("#5f6f8a");
  const high = line([0, 1.2], [9, 4], [20, 18], [42, 35], [66, 31], [84, 12], [92, 5]), deep = line([0, 1.2], [9, 4], [20, 15], [42, 30], [66, 29], [84, 11], [92, 5]);
  m.finish(0.6);
  body(m, 0, 92, line([0, 0.8], [9, 2.2], [24, 7], [45, 8.5], [70, 6], [92, 1.4]), high, deep, (x, up) => {
    const z = up * (up > 0 ? high(x) : deep(x));
    // White at the front, gold behind, fine slanting lines between.
    let c = mix(WHITE, yellow, smooth(52, 68, x + z * 0.35));
    if (x > 24 && x < 64 && Math.sin((x + Math.abs(z) * 0.8) * 0.75) > 0.62) c = mix(c, dusk, 0.6);
    // The bar that hides its eye, and the false eye near its tail.
    if (Math.abs(x - 14.5 - z * 0.1) < 3.6) c = BLACK;
    const spot = Math.hypot(x - 74, z - 18);
    if (spot < 8.5) c = spot < 5.8 ? BLACK : WHITE;
    return c;
  }, 48, 56);
  m.finish(0.25);
  blade(m, (u) => [30 + u * 58, high(30 + u * 58) - 1.5], (u) => [36 + u * 58, high(30 + u * 58) + 5 + 8 * Math.sin(Math.PI * u * 0.9)], (u, v) => (v > 0.8 ? BLACK : mix(WHITE, yellow, smooth(0.1, 0.5, u))), 14, 5);
  blade(m, (u) => [50 + u * 38, -deep(50 + u * 38) + 1.5], (u) => [56 + u * 38, -deep(50 + u * 38) - 5 - 7 * Math.sin(Math.PI * u * 0.9)], (_, v) => (v > 0.8 ? BLACK : yellow), 10, 5);
  tail(m, 90, 5, 17, 11, 0.12, (_, v) => (v > 0.55 && v < 0.75 ? BLACK : v > 0.75 ? WHITE : yellow));
  pair(part, m, [32, 7.6, -4], [14, 9, -4], 11, mix(yellow, WHITE, 0.4));
  eyes(m, 14.5, 4.6, 3, 3.1, ink("#39414d"));
};

const angel: Build = (m, part) => {
  const blue = ink("#1b3fd6"), yellow = ink("#ffd21c"), navy = ink("#0d1550"), sky = ink("#3fb8ff");
  const high = line([0, 2], [10, 13], [26, 27], [48, 33], [72, 25], [92, 7]), deep = line([0, 2], [10, 12], [26, 25], [48, 31], [72, 24], [92, 7]);
  m.finish(0.65);
  body(m, 0, 92, line([0, 1.5], [10, 6], [28, 10.5], [50, 10], [74, 6], [92, 2]), high, deep, (x, up) => {
    const z = up * (up > 0 ? high(x) : deep(x));
    // Gold pinstripes sweeping back and up over the blue.
    let c = mix(blue, yellow, smooth(-0.15, 0.3, Math.sin((z - (x - 30) * 0.16) * 1.02)) * smooth(24, 31, x));
    const face = x + Math.abs(z - 2) * 0.22;
    if (face < 8) c = mix(WHITE, sky, 0.3);
    else if (face < 17) c = navy;
    else if (face < 19.5) c = sky;
    // The dark shoulder, edged in blue.
    const collar = Math.abs(x - 28 - Math.abs(z) * 0.12);
    if (z < 18 && collar < 3.6) c = navy;
    else if (z < 19 && collar < 5) c = sky;
    return c;
  }, 40, 66);
  m.finish(0.25);
  blade(m, (u) => [26 + u * 62, high(26 + u * 62) - 1.5], (u) => [33 + u * 66, high(26 + u * 62) + 5 + 12 * Math.sin(Math.PI * Math.min(u * 0.75 + 0.1, 1)) * (0.5 + u)], (_, v) => (v > 0.82 ? sky : v > 0.35 ? mix(blue, yellow, 0.5 + 0.5 * Math.sin(v * 26)) : blue), 14, 7);
  blade(m, (u) => [46 + u * 42, -deep(46 + u * 42) + 1.5], (u) => [54 + u * 44, -deep(46 + u * 42) - 4 - 12 * Math.sin(Math.PI * Math.min(u * 0.8 + 0.05, 1)) * (0.5 + u)], (_, v) => (v > 0.8 ? sky : mix(navy, blue, 0.5 + 0.5 * Math.sin(v * 22))), 12, 6);
  tail(m, 90, 7, 19, 14, 0.06, mix(yellow, ink("#ff9d00"), 0.25));
  pair(part, m, [31, 10, -5], [17, 11, -5], 13, (u) => mix(navy, yellow, smooth(0.1, 0.5, u)));
  eyes(m, 13.5, 6.4, 5, 3.4, ink("#ffd86b"));
};

const parrot: Build = (m, part) => {
  const teal = ink("#12c4bd"), green = ink("#39d97a"), pink = ink("#ff5d9e"), blue = ink("#2d7bff");
  const high = line([0, 4], [7, 10], [22, 17], [44, 18], [72, 10], [92, 6]), deep = line([0, 4], [7, 9], [22, 16], [44, 18], [72, 10], [92, 6]);
  m.finish(0.65);
  // The beak it crops coral with.
  m.blob(1.5, 0, -0.5, 5, 4.6, 4.8, ink("#fff3d6"), 0, 7, 10);
  body(m, 1, 92, line([0, 2.6], [7, 6.5], [22, 11], [44, 11.5], [72, 6], [92, 2.2]), high, deep, (x, up) => {
    const z = up * (up > 0 ? high(x) : deep(x));
    let c = mix(mix(teal, green, smooth(20, 70, x)), pink, smooth(-0.15, -0.85, up) * 0.85);
    // Rows of big scales, each with a pink edge.
    if (x > 26) c = mix(c, Math.sin(x * 0.95) * Math.sin(z * 1.15 + (Math.floor(x / 3.3) % 2) * 3.14) > 0.35 ? pink : blue, 0.32);
    // Painted face: bands round the eye and the lips.
    if (x < 24) {
      const band = Math.sin(z * 0.75 + x * 0.14);
      c = band > 0.55 ? pink : mix(c, blue, band < -0.6 ? 0.5 : 0);
      if (x < 6) c = pink;
    }
    return c;
  }, 48, 44);
  m.finish(0.25);
  const stripe = (_: number, v: number) => (v > 0.78 ? blue : v > 0.3 ? pink : teal);
  blade(m, (u) => [24 + u * 62, high(24 + u * 62) - 1], (u) => [29 + u * 62, high(24 + u * 62) + 8], stripe, 14, 6);
  blade(m, (u) => [52 + u * 34, -deep(52 + u * 34) + 1], (u) => [57 + u * 34, -deep(52 + u * 34) - 7], stripe, 9, 6);
  tail(m, 90, 6, 24, 17, 0.45, (u, v) => (Math.abs(u - 0.5) > 0.36 ? pink : v > 0.8 ? blue : mix(teal, ink("#ffd21c"), 0.5 * v)));
  pair(part, m, [27, 11, 0], [17, 15, -3], 13, (u, v) => (v < 0.25 ? blue : mix(pink, teal, u)));
  eyes(m, 13, 8, 5, 2.7, ink("#ffcf4a"));
};

// ---- the two that stand their ground ---------------------------------------------
const lion: Build = (m, part) => {
  const red = ink("#b3261a"), dark = ink("#6d120f"), cream = ink("#fff1dd");
  const bands = (x: number) => {
    const b = Math.sin(x * 0.62 + Math.sin(x * 0.21) * 1.1);
    return b > 0.12 ? cream : b > -0.1 ? dark : red;
  };
  const high = line([0, 3], [10, 10], [26, 14], [52, 12], [80, 6], [92, 4.5]), deep = line([0, 3], [10, 9], [26, 13], [52, 11], [80, 6], [92, 4.5]);
  m.finish(0.45);
  body(m, 0, 92, line([0, 2.6], [10, 7.5], [26, 10.5], [52, 8], [80, 3.6], [92, 2]), high, deep, (x, up) => mix(bands(x + Math.abs(up) * 2), cream, smooth(-0.6, -1, up) * 0.6), 64, 20);
  // A quill with a ragged sail behind it, banded like the body.
  const quill = (a: Ink, b: Ink, r: number, hang: Ink) => {
    const at = (u: number): Ink => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u + Math.sin(Math.PI * u) * 2];
    const pts: number[] = [], radii: number[] = [];
    for (let k = 0; k <= 8; k++) {
      pts.push(...at(k / 8));
      radii.push(r * (1 - (k / 8) * 0.8));
    }
    const far = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    m.tube(pts, radii, (u) => (Math.sin(u * far * 0.75) > 0 ? cream : red), 5);
    m.sheet(10, 2, (u, v) => {
      const p = at(u), w = v * (1 - u * 0.75) * (0.8 + 0.2 * Math.sin(u * 14));
      return [p[0] + hang[0] * w, p[1] + hang[1] * w, p[2] + hang[2] * w];
    }, (u) => mix(Math.sin(u * far * 0.75 + 0.5) > 0 ? cream : red, dark, 0.22));
  };
  m.finish(0.3);
  // Along its back: a row of tall spines.
  for (let i = 0; i < 12; i++) {
    const x = 19 + i * 4.6, tall = 26 * Math.sin(Math.PI * (0.3 + i * 0.052)) + 4;
    part("fan", [x, 0, high(x) - 1], () => quill([x, 0, high(x) - 1], [x + 8, (i % 2 ? 1 : -1) * 2.5, high(x) + tall], 0.9, [5.5, 0, -3]));
  }
  // Each side: a fan of long plumes it spreads when it feels crowded.
  for (const s of [1, -1])
    for (let i = 0; i < 9; i++) {
      const a = -0.5 + i * 0.24, long = 42 - Math.abs(i - 3) * 2.6;
      part("fan", [26, s * 9, -1], () =>
        quill([26, s * 9, -1], [26 + Math.sin(a) * long, s * (9 + Math.cos(a) * long * 0.86), -1 + Math.cos(a) * long * 0.22], 0.95, [Math.cos(a) * 6.4, -s * Math.sin(a) * 6.4, -1]),
      );
    }
  blade(m, (u) => [64 + u * 22, high(64 + u * 22) - 1], (u) => [74 + u * 22, high(64 + u * 22) + 13 * Math.sin(Math.PI * (0.3 + u * 0.6))], (u, v) => (Math.sin(u * 17 + v * 9) > 0 ? cream : red), 12, 5);
  blade(m, (u) => [62 + u * 22, -deep(62 + u * 22) + 1], (u) => [72 + u * 22, -deep(62 + u * 22) - 12 * Math.sin(Math.PI * (0.3 + u * 0.6))], (u, v) => (Math.sin(u * 17 + v * 9) > 0 ? cream : red), 12, 5);
  tail(m, 90, 4, 22, 13, -0.15, (_, v) => (Math.sin(v * 22) > 0 ? cream : mix(red, dark, 0.3)), 14);
  // Whiskers over the eyes and under the chin.
  for (const s of [1, -1]) {
    m.tube([9, s * 5, 9, 6, s * 7, 14, 4, s * 8, 18], [1.1, 0.9, 0.3], red, 5);
    m.tube([3, s * 3, -4, -1, s * 5, -8, -2, s * 6, -11], [1, 0.8, 0.3], red, 5);
  }
  eyes(m, 10, 6.6, 6, 2.9, ink("#d9c7a0"));
};

const puffer: Build = (m, part) => {
  const gold = ink("#ffc914"), lemon = ink("#ffe45c"), spot = ink("#3a2410");
  const high = line([0, 4], [8, 12], [24, 19], [46, 19], [70, 11], [90, 4.5]), deep = line([0, 4], [8, 11], [24, 19], [48, 20], [70, 11], [90, 4.5]), wide = line([0, 4], [8, 13], [24, 20], [46, 19], [70, 10], [90, 3]);
  const r = rng(12), spots = Array.from({ length: 46 }, () => [8 + r() * 78, r() * TAU, 2 + r() * 1.7]);
  m.finish(0.8);
  body(m, 0, 90, wide, high, deep, (x, up, side) => {
    const a = Math.atan2(side, up), w = (high(x) + wide(x)) / 2;
    let c = mix(mix(gold, lemon, smooth(0.2, 1, up)), WHITE, smooth(-0.1, -0.7, up));
    for (const [sx, sa, sr] of spots) {
      const d = Math.hypot(x - sx, Math.atan2(Math.sin(a - sa), Math.cos(a - sa)) * w);
      if (Math.cos(sa) > -0.25 && d < sr + 0.7) c = mix(c, spot, smooth(sr + 0.7, sr - 0.4, d));
    }
    return c;
  }, 36, 50);
  m.finish(0.5);
  m.blob(-0.5, 0, -0.5, 3, 4.6, 3.6, mix(gold, ink("#ff9b5e"), 0.5), 0, 6, 10);
  // Prickles, lying flat until it fills with water.
  for (let i = 0; i < 90; i++) {
    const u = (i + 0.5) / 90, x = 12 + u * 62, a = i * 2.399963, y = Math.sin(a) * wide(x), c = Math.cos(a), z = c * (c > 0 ? high(x) : deep(x));
    const n = Math.hypot(y, z) || 1;
    part("spike", [x, y, z], () => m.tube([x, y * 0.97, z * 0.97, x + 2, y + (y / n) * 6.5, z + (z / n) * 6.5], [1.1, 0.15], mix(lemon, WHITE, 0.55), 4));
  }
  m.finish(0.25);
  blade(m, (u) => [64 + u * 13, high(64 + u * 13) - 1], (u) => [72 + u * 12, high(64 + u * 13) + 11 * Math.sin(Math.PI * (0.25 + u * 0.6))], mix(gold, ink("#ff9b1a"), 0.4), 6, 3);
  blade(m, (u) => [66 + u * 12, -deep(66 + u * 12) + 1], (u) => [74 + u * 11, -deep(66 + u * 12) - 9 * Math.sin(Math.PI * (0.25 + u * 0.6))], mix(gold, ink("#ff9b1a"), 0.4), 6, 3);
  tail(m, 88, 4.5, 19, 10, -0.1, mix(gold, ink("#ff9b1a"), 0.35), 10);
  pair(part, m, [31, 18.5, 1], [9, 13, 1], 14, mix(lemon, ink("#ffb03a"), 0.4));
  eyes(m, 14, 14, 9, 5, ink("#7de0d0"));
};

// ---- the big ones -----------------------------------------------------------------
const shark: Build = (m) => {
  const back = ink("#46525f"), flank = ink("#75838e"), belly = ink("#f2f1e8"), tip = ink("#15181d");
  const high = line([0, 0.8], [8, 4], [22, 8], [40, 8.6], [62, 5.6], [84, 2.6], [97, 1.6]), deep = line([0, 0.8], [8, 2.6], [22, 6], [40, 7], [62, 4.6], [84, 2.3], [97, 1.5]), wide = line([0, 0.8], [7, 4.8], [20, 7.6], [38, 8], [62, 4.8], [84, 2.3], [97, 1]);
  m.finish(0.5);
  body(m, 0, 97, wide, high, deep, (x, up, side) => {
    const edge = -0.12 + 0.1 * Math.sin(x * 0.16) - smooth(60, 90, x) * 0.3;
    let c = mix(mix(flank, back, smooth(0.1, 0.8, up)), belly, smooth(edge + 0.1, edge - 0.12, up));
    // Five gill slits ahead of the fins.
    if (x > 19.5 && x < 27.5 && Math.abs(side) > 0.72 && Math.sin((x - 19.5) * 3.9) > 0.72) c = mix(c, tip, 0.55);
    return c;
  }, 64, 36);
  const dipped = (lit: Ink) => (_: number, v: number) => mix(lit, tip, smooth(0.66, 0.8, v));
  m.finish(0.35);
  // A swept fin with some thickness to it, black at the tip.
  const swept = (at: (u: number) => Ink, end: Ink, lit: Ink, thick: Ink) =>
    m.sheet(8, 12, (u, v) => {
      const h = v * TAU, a = at(0.5 - 0.5 * Math.cos(h)), e = Math.sin(h) * (1 - u * 0.9), k = u ** 0.85;
      return [a[0] + (end[0] - a[0]) * k, a[1] + (end[1] - a[1]) * u + thick[1] * e, a[2] + (end[2] - a[2]) * u + thick[2] * e];
    }, (u) => dipped(lit)(0, u), true);
  swept((u) => [35 + u * 13, 0, 8 - u * 0.6], [50.5, 0, 24], back, [0, 0.9, 0]);
  swept((u) => [68 + u * 6, 0, 4.3 - u], [76, 0, 9.5], back, [0, 0.6, 0]);
  swept((u) => [67 + u * 6, 0, -3.8 + u * 0.8], [75.5, 0, -8.5], back, [0, 0.6, 0]);
  for (const s of [1, -1]) {
    swept((u) => [26 + u * 12, s * (7 - u * 0.5), -3], [45, s * 29, -7], mix(back, flank, 0.5), [0, 0, 0.9]);
    swept((u) => [57 + u * 6, s * 4.2, -3], [66, s * 11, -5], mix(back, flank, 0.5), [0, 0, 0.6]);
  }
  // The tail: a long upper lobe, a short lower one.
  blade(m, (u) => [91 + u * 6, 1.8 - u * 3], (u) => [113 - u * 5, 19 - u * 7], (u, v) => mix(back, tip, smooth(0.75, 0.95, v)), 6, 8);
  blade(m, (u) => [90 + u * 7, -1.4 + u], (u) => [103 - u * 2.5, -11 + u * 4], (u, v) => mix(back, tip, smooth(0.7, 0.9, v)), 6, 6);
  eyes(m, 9.5, 5, 1.6, 1.25, ink("#b9c2a6"));
};

const ray: Build = (m, part) => {
  const top = ink("#24405c"), deepTop = ink("#142a40"), under = ink("#f0efe8");
  const r = rng(31), spots = Array.from({ length: 130 }, () => [(r() * 2 - 1) * 52, 10 + r() * 42, 0.8 + r() * 0.9]);
  const lead = (w: number) => 9 + 33 * w ** 1.45 - 2.2 * Math.sin(Math.PI * Math.min(w * 3, 1)), rear = (w: number) => 52 - 13 * Math.sin(Math.PI * w ** 0.8) * 0.75 - 5 * w;
  m.finish(0.6);
  for (const up of [1, -1])
    part("wing", [30, 0, 0], () =>
      m.sheet(
        up > 0 ? 88 : 40,
        up > 0 ? 28 : 5,
        (u, v) => {
          const y = (u * 2 - 1) * 55, w = Math.abs(u * 2 - 1), a = lead(w), b = Math.max(rear(w), a + 0.3);
          const thick = (7.5 * Math.exp(-((w / 0.2) ** 2)) + 2.6 * (1 - w)) * Math.sin(Math.PI * v ** 0.75);
          return [a + (b - a) * v, y, up * thick * (up > 0 ? 1 : 0.6)];
        },
        (u, v) => {
          if (up < 0) return under;
          const y = (u * 2 - 1) * 55, w = Math.abs(u * 2 - 1), x = lead(w) + (Math.max(rear(w), lead(w)) - lead(w)) * v;
          let c = mix(top, deepTop, smooth(0.15, 1, w));
          for (const [sy, sx, sr] of spots) {
            const d = Math.hypot(x - sx, y - sy);
            if (d < sr + 0.5) c = mix(c, WHITE, smooth(sr + 0.5, sr - 0.4, d));
          }
          return c;
        },
      ),
    );
  // The head stands proud of the wings, with a blunt snout.
  body(m, 0, 34, line([0, 1.5], [6, 6], [16, 8.5], [34, 6]), line([0, 1], [7, 5], [18, 8.5], [34, 7.5]), line([0, 1], [8, 4], [34, 4]), (x, up) => (up < -0.2 ? under : mix(top, deepTop, 0.35 + 0.3 * Math.sin(x * 0.4))), 16, 18);
  m.blob(50, 0, 3, 5, 1.2, 4, deepTop);
  // A whip of a tail.
  const pts: number[] = [], radii: number[] = [];
  for (let k = 0; k <= 14; k++) {
    const u = k / 14;
    pts.push(48 + u * 78, 0, 1.5);
    radii.push(1.7 * (1 - u) + 0.3);
  }
  m.tube(pts, radii, deepTop, 6);
  eyes(m, 12, 8, 3.4, 1.7, ink("#c8b98a"));
};

const turtle: Build = (m, part) => {
  const amber = ink("#d98e32"), brown = ink("#6e3d17"), cream = ink("#f6e3ae"), skin = ink("#5e7a3a"), olive = ink("#3f5530");
  // The plates: five down the middle, four each side, as on the real shell.
  const plates: [number, number][] = [[24, 0], [37, 0], [51, 0], [65, 0], [78, 0]];
  for (const s of [1, -1]) plates.push([29, s * 14], [43, s * 17], [58, s * 16.5], [71, s * 12.5]);
  const shell = (u: number, v: number): Ink => {
    // Rings from the crown down to the rim.
    const h = v * TAU, r = Math.sin((u * Math.PI) / 2), x = 49 + Math.cos(h) * 35.5 * r;
    const wide = 28.5 * (1 - smooth(50, 88, x) * 0.2) * (1 + 0.05 * Math.cos(h));
    return [x, Math.sin(h) * wide * r, 13 * Math.cos((u * Math.PI) / 2) ** 0.85 + 2];
  };
  m.finish(0.75);
  m.sheet(30, 76, shell, (u, v) => {
    const [x, y] = shell(u, v);
    if (u > 0.86) return Math.sin(v * TAU * 12) > -0.86 ? mix(brown, amber, 0.35) : cream;
    let a = 1e9, b = 1e9, best = plates[0];
    for (const p of plates) {
      const d = Math.hypot((x - p[0]) * 1.12, y - p[1]);
      if (d < a) [b, a, best] = [a, d, p];
      else if (d < b) b = d;
    }
    if (b - a < 1.1) return cream;
    // Streaks fan out from the back of each plate.
    const ang = Math.atan2(y - best[1], x - best[0] - 5);
    return mix(brown, amber, 0.5 + 0.5 * Math.sin(ang * 9 + best[0]) * smooth(0, 5, a));
  }, true);
  m.finish(0.3);
  m.blob(48, 0, 2.5, 33, 26, 5, cream, 0, 8, 22);
  // Skin: dark scales with pale seams.
  const scales = (u: number, v: number) => (Math.sin(u * 30) * Math.sin(v * 17 + Math.floor((u * 30) / Math.PI) * 1.6) > 0.1 ? mix(olive, brown, 0.35) : mix(skin, cream, 0.45));
  m.tube([23, 0, 4, 16, 0, 5, 9, 0, 5.5], [8, 7, 6.5], scales, 12);
  m.blob(7.5, 0, 6, 9.5, 7.2, 6.4, (x, y) => (Math.sin(x * 9) * Math.sin(y * 9 + 1) > 0.05 ? mix(olive, brown, 0.3) : mix(skin, cream, 0.4)), 0, 14, 20);
  m.blob(-0.8, 0, 4.6, 3.2, 3.6, 3, mix(cream, brown, 0.35), 0, 6, 10);
  // Flippers: long oars in front, short paddles behind.
  for (const s of [1, -1]) {
    const oar = (root: Ink, reach: [number, number], long: number, wide: number) => {
      m.sheet(14, 14, (u, v) => {
        const h = v * TAU, w = wide * Math.sin(Math.PI * (0.22 + 0.74 * u)) ** 0.75 * (1 - u * 0.25), sweep = u * u * long * 0.42;
        const c = Math.cos(h) * w, t = Math.sin(h) * 1.7 * (1 - u * 0.75);
        return [root[0] + reach[0] * long * u + sweep + c * reach[1], s * (root[1] + reach[1] * long * u) - s * c * reach[0], root[2] + t];
      }, scales, true);
    };
    part("flipper", [25, s * 19, 2], () => oar([25, 17, 2], [-0.12, 0.99], 44, 7.2));
    part("paddle", [76, s * 15, 2], () => oar([76, 13, 2], [0.62, 0.78], 17, 5.6));
  }
  m.tube([83, 0, 2, 93, 0, 1], [2.6, 0.5], skin, 7);
  eyes(m, 5, 5.7, 8, 1.9, ink("#2c2210"));
};

// ---- jellyfish ---------------------------------------------------------------------
// Painted pale violet; each one's own colour is turned from this on the card.
const HALO = [8, 14];
const jelly: Build = (m, part) => {
  const violet = ink("#a94dff"), pale = ink("#e3b8ff"), rose = ink("#ff3fa4");
  const dome = (u: number, v: number, k = 1): Ink => {
    const a = u * Math.PI * 0.56, h = v * TAU;
    // The rim is scalloped.
    const r = 30 * k * Math.sin(a) * (1 + 0.035 * smooth(0.8, 1, u) * Math.cos(h * 16));
    return [28 - 26 * k * Math.cos(a) - 1.5, Math.cos(h) * r, Math.sin(h) * r];
  };
  // Inside first: the frilled arms, the four rings, then the bell over them.
  m.finish(0.3, 0.7);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    part("trail", [20, i * 1.7, 0.6], () =>
      m.sheet(16, 4, (u, v) => {
        const w = (v - 0.5) * 11 * (1 - u * 0.8), r = 5 * (1 - u * 0.4), f = Math.sin(u * 26 + v * 3 + i) * 2.6 * Math.abs(v - 0.5) * 2;
        return [20 + u * 58, Math.cos(a) * r - Math.sin(a) * w + Math.cos(a) * f, Math.sin(a) * r + Math.cos(a) * w + Math.sin(a) * f];
      }, (_, v) => mix(pale, rose, 0.35 + Math.abs(v - 0.5) * 0.9)),
    );
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU, r = 27.5, long = 62 + ((i * 37) % 24), pts: number[] = [], radii: number[] = [];
    for (let k = 0; k <= 11; k++) {
      const u = k / 11;
      pts.push(29 + u * long, Math.cos(a) * r * (1 - u * 0.45), Math.sin(a) * r * (1 - u * 0.45));
      radii.push(0.62 * (1 - u * 0.7));
    }
    part("trail", [29, i * 0.9, 1], () => m.tube(pts, radii, mix(violet, pale, 0.5), 4));
  }
  part("bell", [28, 0, 0], () => {
    m.finish(0.4, 1);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.8, ring: number[] = [], radii: number[] = [];
      for (let k = 0; k <= 16; k++) {
        const h = -2.2 + (k / 16) * 4.4, q = 11 - Math.cos(h) * 5.2, t = Math.sin(h) * 5.6;
        ring.push(12.5, Math.cos(a) * q - Math.sin(a) * t, Math.sin(a) * q + Math.cos(a) * t);
        radii.push(1.5);
      }
      m.tube(ring, radii, rose, 6);
    }
    m.finish(0.9, 0.55);
    m.sheet(20, 64, (u, v) => dome(u, v), (u, v) => mix(mix(pale, violet, smooth(0.1, 0.9, u)), rose, (Math.cos(v * TAU * 16) > 0.75 ? 0.35 : 0) * smooth(0.25, 0.6, u) + smooth(0.93, 1, u) * 0.6), true);
  });
  // A soft light around it, seen only at night. (A shine below 0 marks it.)
  m.finish(-1, 1);
  m.blob(22, 0, 0, 62, 62, 62, violet, 0, HALO[0], HALO[1]);
};

const BUILDS: Record<Kind, Build> = {
  tang: tangs(ink("#1f55ee"), ink("#0a1234"), ink("#ffd01a"), 1),
  yellowtang: tangs(ink("#ffd41c"), null, ink("#ffc000"), 1.4),
  clown, turtle, ray, shark, jelly, anthias, parrot, angel, butterfly, lion, puffer,
};
/** Everyone, in drawing order: the see-through ones last. */
export const KINDS = ["shark", "ray", "turtle", "parrot", "lion", "puffer", "angel", "butterfly", "tang", "yellowtang", "clown", "anthias", "jelly"] as const satisfies readonly Kind[];

export type SwimmerMesh = {
  vertices: Float32Array;
  indices: Uint16Array;
  /** Where each kind's triangles are, and the vertex they count from. */
  ranges: Record<Kind, { start: number; count: number; base: number }>;
  /** The jellyfish's last triangles are only its halo: no shadow, no day. */
  halo: number;
};

export function buildSwimmers(): SwimmerMesh {
  const s = createSolid(20000);
  const all: Float32Array[] = [], tris: Uint16Array[] = [];
  const ranges = {} as SwimmerMesh["ranges"];
  let start = 0, base = 0;
  for (const kind of KINDS) {
    s.nv = s.ni = 0;
    const m = sculptor(s), tags: [number, number, number, Ink][] = [];
    BUILDS[kind](m, (part, hinge, make) => {
      const from = s.nv;
      make();
      tags.push([from, s.nv, PART[part], hinge]);
    });
    const v = new Float32Array(s.nv * SWIMMER_STRIDE);
    for (let i = 0; i < s.nv; i++) {
      const a = i * SOLID_STRIDE, b = i * SWIMMER_STRIDE, k = s.v;
      v.set([k[a] / 100, k[a + 1] / 100, k[a + 2] / 100, 0, k[a + 3], k[a + 4], k[a + 5], k[a + 9], k[a + 6], k[a + 7], k[a + 8], k[a + 10]], b);
    }
    for (const [from, to, part, hinge] of tags)
      for (let i = from; i < to; i++) {
        v[i * SWIMMER_STRIDE + 3] = part;
        v.set(part === PART.trail ? hinge : hinge.map((x) => x / 100), i * SWIMMER_STRIDE + 12);
      }
    all.push(v);
    tris.push(s.i.slice(0, s.ni));
    ranges[kind] = { start, count: s.ni, base };
    start += s.ni;
    base += s.nv;
  }
  const vertices = new Float32Array(base * SWIMMER_STRIDE), indices = new Uint16Array(start);
  all.forEach((v, i) => vertices.set(v, ranges[KINDS[i]].base * SWIMMER_STRIDE));
  tris.forEach((t, i) => indices.set(t, ranges[KINDS[i]].start));
  return { vertices, indices, ranges, halo: HALO[0] * HALO[1] * 6 };
}
