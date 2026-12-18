/**
 * The reef's animals, as plain data and a pure step function, so their
 * behaviour can be tested outside a browser.
 *
 * Units are CSS px in viewport space, y down. Every animal carries a spine:
 * a chain of points that follows the head (the trick from the 21st.dev
 * "Koi Pond" reference), which gives natural curved turns for free.
 */

export type Kind =
  | "tang" | "yellowtang" | "clown" | "turtle" | "ray" | "shark" | "jelly"
  | "anthias" | "parrot" | "angel" | "butterfly" | "lion" | "puffer";

export type Rect = { x: number; y: number; w: number; h: number };

export type Animal = {
  kind: Kind;
  x: number;
  y: number;
  /** Heading, radians. */
  a: number;
  /** Speed, px/s. */
  v: number;
  /** Body length, px. */
  len: number;
  /** 0 just under the surface, 1 on the sand. */
  z: number;
  /** Swim cycle phase. */
  ph: number;
  /** Seeded wander state. */
  seed: number;
  /** Seconds of fright left after a stir. */
  fear: number;
  away: number;
  /** For schools and pairs: which group. */
  group: number;
  /** 0 calm .. 1: puffed up, fins spread, or nose down at the coral. */
  mood: number;
  /** Seconds it stays that way, and seconds before it can be upset again. */
  hold: number;
  tired: number;
  /** Comes up from the deep only at night. */
  nocturnal: boolean;
  spine: Float32Array;
};

export type World = {
  W: number;
  H: number;
  t: number;
  /** Text boxes to swim around. */
  avoid: Rect[];
  /** Where the visitor last stirred, if recently. */
  stir: { x: number; y: number; age: number } | null;
  /** Schools called together round a point, if any. */
  gather?: Gather | null;
};

/**
 * Some schools, each coming in from a point of its own, become one school
 * circling `x, y` at about radius `r`. `age` is seconds since the call.
 */
export type Gather = { x: number; y: number; r: number; from: Record<number, [number, number]>; age: number };

/** Seconds for each school to come from its own point to the middle. */
const COMING = 2.5;

export const SPEC: Record<Kind, { len: [number, number]; cruise: number; turn: number; z: [number, number]; spine: number; hz: number }> = {
  tang: { len: [34, 46], cruise: 70, turn: 3.2, z: [0.35, 0.75], spine: 7, hz: 2.6 },
  yellowtang: { len: [28, 38], cruise: 64, turn: 3.2, z: [0.35, 0.75], spine: 7, hz: 2.8 },
  clown: { len: [24, 30], cruise: 38, turn: 4, z: [0.7, 0.9], spine: 7, hz: 3.4 },
  turtle: { len: [120, 140], cruise: 26, turn: 0.45, z: [0.2, 0.5], spine: 4, hz: 0.45 },
  ray: { len: [150, 180], cruise: 34, turn: 0.55, z: [0.45, 0.8], spine: 9, hz: 0.5 },
  shark: { len: [190, 220], cruise: 42, turn: 0.6, z: [0.5, 0.85], spine: 9, hz: 0.9 },
  jelly: { len: [46, 84], cruise: 9, turn: 0.4, z: [0.1, 0.4], spine: 6, hz: 0.55 },
  anthias: { len: [20, 28], cruise: 58, turn: 3.6, z: [0.45, 0.8], spine: 5, hz: 3 },
  parrot: { len: [66, 82], cruise: 44, turn: 1.6, z: [0.55, 0.85], spine: 7, hz: 1.5 },
  angel: { len: [56, 66], cruise: 34, turn: 1.5, z: [0.4, 0.7], spine: 6, hz: 1.3 },
  butterfly: { len: [38, 46], cruise: 40, turn: 2.4, z: [0.4, 0.7], spine: 5, hz: 2.2 },
  lion: { len: [72, 84], cruise: 14, turn: 0.6, z: [0.6, 0.8], spine: 6, hz: 0.6 },
  puffer: { len: [50, 60], cruise: 20, turn: 0.9, z: [0.4, 0.7], spine: 5, hz: 1.8 },
};

/** Who darts from a hand; the lionfish and the puffer stand their ground. */
const SHY = new Set<Kind>(["tang", "yellowtang", "clown", "anthias", "parrot", "angel", "butterfly"]);
const PROUD = new Set<Kind>(["lion", "puffer"]);
/** Longer than this, px, and it takes up room. */
const ROOM = 48;
/** How long they stay puffed up, then how long before they mind again. */
const HOLD = 2;
const TIRED = 5;

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TAU = Math.PI * 2;
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Smooth 1D noise from a seed: the wander. */
function wander(seed: number, t: number) {
  return Math.sin(t * 0.31 + seed) * 0.6 + Math.sin(t * 0.137 + seed * 2.3) * 0.9 + Math.sin(t * 0.071 + seed * 4.1) * 0.5;
}

/** The cast for a viewport. Phones get a smaller school. */
export function cast(W: number, H: number, seed = 7): Animal[] {
  const r = rng(seed);
  const small = W < 700;
  const scale = small ? 0.85 : Math.min(1.45, Math.max(1, W / 1100));
  const list: [Kind, number, number][] = [
    ["tang", small ? 7 : 12, 1],
    ["yellowtang", small ? 5 : 10, 2],
    ["clown", 2, 3],
    ["turtle", 1, 0],
    ["ray", 1, 0],
    ["shark", 1, 0],
    ["jelly", small ? 5 : 9, 0],
    ["anthias", small ? 10 : 22, 4],
    ["parrot", small ? 2 : 3, 5],
    ["angel", 2, 6],
    ["butterfly", small ? 0 : 2, 7],
    ["lion", 1, 0],
    ["puffer", 1, 0],
  ];
  const out: Animal[] = [];
  for (const [kind, n, group] of list) {
    const s = SPEC[kind];
    // Schools and pairs start together; loners anywhere.
    const gx = W * (0.15 + 0.7 * r());
    const gy = H * (0.15 + 0.7 * r());
    for (let i = 0; i < n; i++) {
      const len = (s.len[0] + (s.len[1] - s.len[0]) * r()) * scale;
      const x = group ? gx + (r() - 0.5) * len * 4 : W * (r() * 1.2 - 0.1);
      const y = group ? gy + (r() - 0.5) * len * 3 : H * (r() * 1.2 - 0.1);
      const a = r() * TAU;
      const spine = new Float32Array(s.spine * 2);
      for (let k = 0; k < s.spine; k++) {
        spine[k * 2] = x - Math.cos(a) * (len * k) / (s.spine - 1);
        spine[k * 2 + 1] = y - Math.sin(a) * (len * k) / (s.spine - 1);
      }
      out.push({
        kind, x, y, a, v: s.cruise * scale, len, z: s.z[0] + (s.z[1] - s.z[0]) * r(),
        ph: r() * TAU, seed: r() * 1000, fear: 0, away: 0, group, mood: 0, hold: 0, tired: 0,
        nocturnal: kind === "jelly" && i >= (small ? 3 : 5), spine,
      });
    }
  }
  return out;
}

/** Push from text boxes: zero outside the padded box, strong near its middle. */
export function avoidance(x: number, y: number, rects: Rect[], pad: number): [number, number] {
  let fx = 0;
  let fy = 0;
  for (const b of rects) {
    const x0 = b.x - pad, y0 = b.y - pad, x1 = b.x + b.w + pad, y1 = b.y + b.h + pad;
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    // Toward the nearest edge, harder the deeper inside.
    const dl = x - x0, dr = x1 - x, dt = y - y0, db = y1 - y;
    const m = Math.min(dl, dr, dt, db);
    const k = 1 + m / pad;
    if (m === dl) fx -= k;
    else if (m === dr) fx += k;
    else if (m === dt) fy -= k;
    else fy += k;
  }
  return [fx, fy];
}

const shift = (f: Animal, dy: number) => {
  f.y += dy;
  for (let i = 1; i < f.spine.length; i += 2) f.spine[i] += dy;
};

/**
 * Move the whole cast by a scroll delta: nearer animals move more. Given the
 * screen's height, whoever leaves one end comes back in at the other, so the
 * sea stays full however far the page goes. Schools go round together.
 */
export function scrollBy(animals: Animal[], dy: number, H = Infinity) {
  for (const f of animals) shift(f, -dy * (0.45 + (1 - f.z) * 0.35));
  if (H === Infinity) return;
  for (let i = 0; i < animals.length; i++) {
    const f = animals[i];
    if (f.group && animals.findIndex((o) => o.group === f.group) < i) continue;
    const mates = f.group ? animals.filter((o) => o.group === f.group) : [f];
    const lo = Math.min(...mates.map((o) => o.y - o.len * 1.4)), hi = Math.max(...mates.map((o) => o.y + o.len * 1.4));
    // 60px more for the shadows, which fall below them.
    const off = dy > 0 ? hi + 60 < 0 : lo > H + 60;
    if (!off) continue;
    const round = hi - lo + H + 120, times = Math.ceil((dy > 0 ? -hi : lo - H) / round);
    for (const o of mates) shift(o, (dy > 0 ? 1 : -1) * round * times);
  }
}

export function step(animals: Animal[], w: World, dt: number) {
  const { W, H, t } = w;
  const margin = Math.max(W, H) * 0.12;
  const g = w.gather;
  const called = (f: Animal) => !!g && f.group in g.from;
  // Once they've all come in, the schools are one.
  const one = !!g && g.age > COMING;
  for (let i = 0; i < animals.length; i++) {
    const f = animals[i];
    const s = SPEC[f.kind];
    const mine = called(f);
    const scale = f.len / s.len[1];
    const cruise = s.cruise * Math.max(scale, 0.7);

    // Where it wants to go: its own wander.
    let want = f.a + wander(f.seed, t) * dt * 1.6;
    let dx = Math.cos(want);
    let dy = Math.sin(want);

    if (f.group) {
      // Schools: stay close, line up, don't touch.
      let cx = 0, cy = 0, ax = 0, ay = 0, n = 0;
      for (let j = 0; j < animals.length; j++) {
        const o = animals[j];
        if (j === i || (o.group !== f.group && !(one && mine && called(o)))) continue;
        const ex = o.x - f.x, ey = o.y - f.y;
        const d = Math.hypot(ex, ey);
        if (d > f.len * 7) continue;
        n++;
        cx += ex;
        cy += ey;
        ax += Math.cos(o.a);
        ay += Math.sin(o.a);
        const keep = Math.max(f.len, o.len) * 1.1;
        if (d < keep && d > 0.01) {
          dx -= (ex / d) * (keep - d) / keep * 3;
          dy -= (ey / d) * (keep - d) / keep * 3;
        }
      }
      if (n) {
        const tether = f.kind === "clown" ? 1.4 : mine ? 0.3 : 0.6;
        dx += (cx / n / (f.len * 4)) * tether + (ax / n) * 0.5;
        dy += (cy / n / (f.len * 4)) * tether + (ay / n) * 0.5;
      }
    }

    // Called: first to the middle by way of its own point, then round and round.
    let hurry = 1;
    if (g && mine) {
      const [sx, sy] = g.from[f.group], k = clamp(g.age / COMING, 0, 1), e = k * k * (3 - 2 * k);
      const cx = sx + (g.x - sx) * e, cy = sy + (g.y - sy) * e;
      const ex = cx - f.x, ey = cy - f.y, d = Math.hypot(ex, ey) || 1;
      // Each keeps to its own lane of the ring, so they fill it rather than queue.
      const lane = g.r * (1 + 0.8 * ((f.seed * 7.31) % 1));
      const out = clamp((d - lane) / lane, -1, 3);
      // Clockwise, as the screen sees it.
      dx = dx * 0.2 + (ey / d) * 1.6 + (ex / d) * out * 2.2;
      dy = dy * 0.2 - (ex / d) * 1.6 + (ey / d) * out * 2.2;
      // Far off, it hurries.
      hurry = 1 + clamp((d - g.r * 2) / (g.r * 3), 0, 3);
    }

    // The bigger ones go round each other.
    if (f.len > ROOM)
      for (const o of animals) {
        if (o === f || o.len <= ROOM || (f.group && o.group === f.group) || (one && mine && called(o))) continue;
        const ex = o.x - f.x, ey = o.y - f.y, d = Math.hypot(ex, ey) || 1, keep = (f.len + o.len) * 0.75;
        if (d >= keep) continue;
        dx -= (ex / d) * ((keep - d) / keep) * 3;
        dy -= (ey / d) * ((keep - d) / keep) * 3;
      }

    // Soft walls a little outside the screen: they can leave and come back.
    if (f.x < -margin) dx += (-margin - f.x) / margin * 2;
    if (f.x > W + margin) dx -= (f.x - W - margin) / margin * 2;
    if (f.y < -margin) dy += (-margin - f.y) / margin * 2;
    if (f.y > H + margin) dy -= (f.y - H - margin) / margin * 2;

    // Swim around text, not under it.
    const [px, py] = avoidance(f.x, f.y, w.avoid, f.len * 0.6 + 12);
    dx += px * 2.2;
    dy += py * 2.2;

    // A stir frightens the small fish; the big ones don't care.
    const shy = SHY.has(f.kind), proud = PROUD.has(f.kind), jelly = f.kind === "jelly";
    f.hold -= dt;
    f.tired -= dt;
    if (w.stir && (shy || proud || jelly) && w.stir.age < 0.2) {
      const ex = f.x - w.stir.x, ey = f.y - w.stir.y;
      const d = Math.hypot(ex, ey);
      if (d < 140) {
        if (!proud) f.fear = Math.max(f.fear, 0.6 + (140 - d) / 140);
        else if (f.tired <= 0) {
          f.hold = HOLD;
          f.tired = HOLD + TIRED;
        }
        f.away = Math.atan2(ey, ex);
      }
    }
    // Parrotfish stop now and then to nibble at the coral.
    const nibble = f.kind === "parrot" && f.fear <= 0 && Math.sin(t * 0.42 + f.seed) > 0.72;
    const upset = proud && f.hold > 0;
    if (upset) f.mood = Math.min(1, f.mood + dt / 0.25);
    else f.mood = clamp(f.mood + (nibble ? dt / 0.6 : -dt / (proud ? 2.5 : 0.6)), 0, 1);
    let speed = cruise * hurry;
    let turn = s.turn;
    if (f.fear > 0) {
      f.fear -= dt;
      dx += Math.cos(f.away) * 3;
      dy += Math.sin(f.away) * 3;
      // A jellyfish can only drift off.
      speed = cruise * (jelly ? 2 : 3.2);
      turn = s.turn * 3;
    }
    if (hurry > 1) turn = s.turn * Math.min(hurry, 2.5);
    if (nibble) speed = cruise * 0.12;
    if (upset) speed = cruise * 0.3;
    if (jelly) speed *= 0.6 + 0.8 * Math.max(0, Math.sin(f.ph));

    want = Math.atan2(dy, dx);
    f.a += clamp(wrap(want - f.a), -turn * dt, turn * dt);
    f.v += (speed - f.v) * Math.min(1, dt * 2);
    f.x += Math.cos(f.a) * f.v * dt;
    f.y += Math.sin(f.a) * f.v * dt;
    f.ph += dt * TAU * s.hz * (0.6 + 0.4 * (f.v / cruise));

    // Rise and sink, slowly.
    f.z = clamp(f.z + Math.sin(t * 0.05 + f.seed) * dt * 0.01, s.z[0], s.z[1]);

    // Far away (a scroll threw it off): bring it back from another edge.
    const far = Math.max(W, H) * 0.6;
    if (f.y < -far || f.y > H + far || f.x < -far || f.x > W + far) respawn(f, W, H, t);

    // The spine follows the head.
    const n = f.spine.length / 2;
    const seg = f.len / (n - 1);
    f.spine[0] = f.x;
    f.spine[1] = f.y;
    for (let k = 1; k < n; k++) {
      const ex = f.spine[k * 2] - f.spine[k * 2 - 2];
      const ey = f.spine[k * 2 + 1] - f.spine[k * 2 - 1];
      const d = Math.hypot(ex, ey) || 1;
      f.spine[k * 2] = f.spine[k * 2 - 2] + (ex / d) * seg;
      f.spine[k * 2 + 1] = f.spine[k * 2 - 1] + (ey / d) * seg;
    }
  }
}

function respawn(f: Animal, W: number, H: number, t: number) {
  const r = rng(Math.floor(f.seed * 13 + t * 7));
  const side = Math.floor(r() * 4);
  const m = f.len;
  f.x = side === 0 ? -m : side === 1 ? W + m : W * r();
  f.y = side === 2 ? -m : side === 3 ? H + m : H * r();
  f.a = Math.atan2(H / 2 - f.y, W / 2 - f.x) + (r() - 0.5) * 1.2;
  for (let k = 0; k < f.spine.length / 2; k++) {
    f.spine[k * 2] = f.x;
    f.spine[k * 2 + 1] = f.y;
  }
}
