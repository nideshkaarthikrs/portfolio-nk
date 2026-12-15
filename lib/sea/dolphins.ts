/**
 * The pod: how the dolphins swim, breathe and leap, as plain data and a pure
 * step, like swim.ts.
 *
 * Units are CSS px: x right, y down the page, z up out of the water (0 is
 * the surface, negative is under it). A dolphin's position is its nose; the
 * rest of its body lies along the path the nose took, in 3D, so its back
 * arches over a leap and it goes in nose first without any posing.
 */
import { avoidance, rng, type Rect } from "./swim";

/** How much height shows on screen: screen y = y - z * TILT. */
export const TILT = 0.7;
/** Launch angle, and the rest in body lengths: real gravity for 2.5 m. */
export const LAUNCH = (50 * Math.PI) / 180;
export const GRAVITY = 3.92;
export const RANGE = 2.4;
/** Points along the body, nose to fluke. */
export const SPINE = 9;

const SPEED = Math.sqrt((RANGE * GRAVITY) / Math.sin(2 * LAUNCH));
const FORWARD = SPEED * Math.cos(LAUNCH);
const UPWARD = SPEED * Math.sin(LAUNCH);
/** The last stretch before a leap: dip, then climb. */
const CLIMB = 1.6;
const CRUISE = 0.45;
const BREATH = 1.9;
const SETTLE = 0.8;
/** Breathing room between a leap and any text, px. */
const PAD = 32;
const TRAIL = 80;
const CURVE = 33;

const TAU = Math.PI * 2;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export type Phase = "cruise" | "breathe" | "runup" | "air" | "reenter";

export type Dolphin = {
  x: number;
  y: number;
  z: number;
  /** Heading on the water, and up/down angle, radians. */
  a: number;
  pitch: number;
  roll: number;
  /** Speed over the water, px/s. */
  v: number;
  len: number;
  /** Tail beat: phase, and how hard (0 gliding, 1 sprinting). */
  ph: number;
  beat: number;
  phase: Phase;
  seed: number;
  /** x, y, z per point, nose to fluke. */
  spine: Float32Array;

  /** Seconds into the current phase. */
  clock: number;
  /** Seconds until it needs air. */
  breath: number;
  /** Depth it started the current manoeuvre from. */
  from: number;
  /** Where the nose has been, newest first. */
  trail: Float32Array;
  trailN: number;
  /** The swim to take-off: points along it, its length, how far along. */
  path: Float32Array;
  pathLen: number;
  along: number;
  /** Pace of that swim, so a pair arrives together. */
  pace: number;
  /** Where it left the water. */
  ox: number;
  oy: number;
};

export type SeaEvent = { type: "bulge" | "exit" | "entry" | "breath"; x: number; y: number; a: number; len: number };

export type PodWorld = { W: number; H: number; t: number; avoid: Rect[]; scrolling: boolean };

export type Pod = {
  dolphins: Dolphin[];
  /** Seconds until the pod next wants to leap. */
  nextLeap: number;
  /** Seconds it has been looking for a clear lane. */
  looking: number;
  /** A clear lane nobody can reach yet: they swim round to the start of it. */
  lane: { x: number; y: number; a: number } | null;
  rand: () => number;
};

/** How many swim here: phones get a smaller pod. */
export const podSize = (W: number) => (W < 700 ? 3 : 5);

/** Is anyone in the middle of a leap? */
export const leaping = (pod: Pod) => pod.dolphins.some((d) => d.phase === "runup" || d.phase === "air" || d.phase === "reenter");

export function createPod(W: number, H: number, seed = 7): Pod {
  const rand = rng(seed);
  const phone = W < 700;
  const scale = phone ? 0.8 : Math.min(1.45, Math.max(1, W / 1100));
  const sizes = phone ? [1, 0.95, 0.72] : [1, 0.94, 0.7, 0.97, 0.9];
  // They arrive from the right, into the open water beside the hero's words
  // (below them on a phone), already lined up for a first leap.
  const a = Math.PI;
  const dolphins = sizes.map((size, i): Dolphin => {
    const len = (150 + 20 * rand()) * scale * size;
    const x = W + len * (2.3 + i * 0.5);
    const y = H * (phone ? 0.76 : 0.55) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * len * 0.8;
    const d: Dolphin = {
      x, y, z: -len * 0.28, a, pitch: 0, roll: 0, v: len * CRUISE, len,
      ph: rand() * TAU, beat: 0.5, phase: "cruise", seed: rand() * 1000,
      spine: new Float32Array(SPINE * 3), clock: 0, breath: 7 + i * 1.3 + rand() * 4, from: 0,
      trail: new Float32Array(TRAIL * 3), trailN: 0,
      path: new Float32Array(CURVE * 2), pathLen: 0, along: 0, pace: 1, ox: 0, oy: 0,
    };
    layTrail(d);
    return d;
  });
  return { dolphins, nextLeap: 1.2, looking: 0, lane: null, rand };
}

/** Make the pod want to leap now. It still waits for a clear lane. */
export function requestLeap(pod: Pod) {
  pod.nextLeap = 0;
}

/** Move the whole pod by a scroll delta, mid-leap or not. */
export function scrollPod(pod: Pod, dy: number) {
  for (const d of pod.dolphins) {
    d.y -= dy;
    d.oy -= dy;
    for (let i = 1; i < d.spine.length; i += 3) d.spine[i] -= dy;
    for (let i = 1; i < d.trail.length; i += 3) d.trail[i] -= dy;
    for (let i = 1; i < d.path.length; i += 2) d.path[i] -= dy;
  }
}

/** The box on screen a whole leap passes through, from its take-off point. */
export function leapLane(x: number, y: number, a: number, len: number): Rect {
  const x1 = x + Math.cos(a) * RANGE * len;
  const y1 = y + Math.sin(a) * RANGE * len;
  const left = Math.min(x, x1) - len * 0.3;
  const top = Math.min(y, y1) - len * (0.715 * TILT + 0.2);
  return { x: left, y: top, w: Math.max(x, x1) + len * 0.3 - left, h: Math.max(y, y1) + len * 0.2 - top };
}

function laneClear(x: number, y: number, a: number, len: number, w: PodWorld) {
  const b = leapLane(x, y, a, len);
  const x1 = x + Math.cos(a) * RANGE * len;
  const edge = len * 0.1;
  if (Math.min(x, x1) < edge || Math.max(x, x1) > w.W - edge || b.y < 0 || b.y + b.h > w.H) return false;
  return !w.avoid.some(
    (r) => b.x < r.x + r.w + PAD && b.x + b.w > r.x - PAD && b.y < r.y + r.h + PAD && b.y + b.h > r.y - PAD,
  );
}

/** Can it swim from here to that take-off without an awkward turn? */
function reach(d: Dolphin, x: number, y: number, a: number, most = 1.1) {
  const dist = Math.hypot(x - d.x, y - d.y);
  if (dist < d.len * 1.9 || dist > d.len * 7) return Infinity;
  const to = Math.atan2(y - d.y, x - d.x);
  const turn = Math.max(Math.abs(wrap(to - d.a)), Math.abs(wrap(a - to)));
  return turn > most ? Infinity : turn + dist / (d.len * 8);
}

/** Commit to a leap: a smooth curve from here to the take-off point. */
function startRunup(d: Dolphin, x: number, y: number, a: number) {
  const m = Math.hypot(x - d.x, y - d.y);
  const m0x = Math.cos(d.a) * m, m0y = Math.sin(d.a) * m;
  const m1x = Math.cos(a) * m, m1y = Math.sin(a) * m;
  let total = 0;
  for (let i = 0; i < CURVE; i++) {
    const u = i / (CURVE - 1), u2 = u * u, u3 = u2 * u;
    const h0 = 2 * u3 - 3 * u2 + 1, h1 = u3 - 2 * u2 + u, h2 = 3 * u2 - 2 * u3, h3 = u3 - u2;
    d.path[i * 2] = h0 * d.x + h1 * m0x + h2 * x + h3 * m1x;
    d.path[i * 2 + 1] = h0 * d.y + h1 * m0y + h2 * y + h3 * m1y;
    if (i) total += Math.hypot(d.path[i * 2] - d.path[i * 2 - 2], d.path[i * 2 + 1] - d.path[i * 2 - 1]);
  }
  d.pathLen = total;
  d.along = 0;
  d.pace = 1;
  // The lane's own heading and start: what gets checked on the way, and flown.
  d.ox = x;
  d.oy = y;
  d.roll = 0;
  d.phase = "runup";
  d.clock = 0;
  d.from = d.z;
}

/** The heading the run-up's curve ends on. */
const laneHeading = (d: Dolphin) =>
  Math.atan2(d.path[CURVE * 2 - 1] - d.path[CURVE * 2 - 3], d.path[CURVE * 2 - 2] - d.path[CURVE * 2 - 4]);

/** How far behind a take-off point to line up, body lengths. */
const LINE_UP = 2.6;

/** No one is lined up: pick the clear lane that's least trouble to swim to. */
function chooseLane(pod: Pod, w: PodWorld) {
  const d = pod.dolphins[0];
  if (pod.lane && laneClear(pod.lane.x, pod.lane.y, pod.lane.a, d.len, w)) return;
  pod.lane = null;
  let best = Infinity;
  for (let i = 0; i < 120; i++) {
    const x = w.W * pod.rand(), y = w.H * pod.rand();
    const a = (pod.rand() < 0.5 ? 0 : Math.PI) + (pod.rand() - 0.5) * 0.4;
    if (!laneClear(x, y, a, d.len, w)) continue;
    const sx = x - Math.cos(a) * d.len * LINE_UP, sy = y - Math.sin(a) * d.len * LINE_UP;
    const cost = Math.hypot(sx - d.x, sy - d.y) / d.len + Math.abs(wrap(a - d.a)) * 1.5;
    if (cost < best) {
      best = cost;
      pod.lane = { x, y, a };
    }
  }
}

/** Where companions leap: beside and behind the first, nearest first (side, back, in body lengths). */
const PLACES = [[0.65, 0.3], [-0.65, 0.3], [0.7, 0.9], [-0.7, 0.9], [1.25, 0.6], [-1.25, 0.6], [0.8, 1.5], [-0.8, 1.5]];

type Start = { d: Dolphin; x: number; y: number; a: number };

/** Who could go with this one, one on each side, up to `most`. */
function companions(pod: Pod, w: PodWorld, first: Start, most: number): Start[] {
  const out: Start[] = [];
  const taken = new Set<number>();
  const { a, d: lead } = first;
  for (const [side, back] of PLACES) {
    if (out.length >= most) break;
    if (taken.has(Math.sign(side))) continue;
    const x = first.x - Math.sin(a) * side * lead.len - Math.cos(a) * back * lead.len;
    const y = first.y + Math.cos(a) * side * lead.len - Math.sin(a) * back * lead.len;
    const d = pod.dolphins.find(
      (o) => o !== lead && o.phase === "cruise" && !out.some((s) => s.d === o) && reach(o, x, y, a, 1.35) < Infinity && laneClear(x, y, a, o.len, w),
    );
    if (!d) continue;
    out.push({ d, x, y, a });
    taken.add(Math.sign(side));
  }
  return out;
}

function lookForLeap(pod: Pod, w: PodWorld) {
  const { rand, dolphins } = pod;
  const starts: (Start & { cost: number })[] = [];
  for (const d of dolphins) {
    if (d.phase !== "cruise") continue;
    for (let i = 0; i < 48; i++) {
      const x = w.W * rand(), y = w.H * rand();
      const a = (rand() < 0.5 ? 0 : Math.PI) + (rand() - 0.5) * 0.7;
      const cost = reach(d, x, y, a);
      if (cost < Infinity && laneClear(x, y, a, d.len, w)) starts.push({ d, x, y, a, cost });
    }
  }
  if (!starts.length) {
    chooseLane(pod, w);
    return false;
  }
  pod.lane = null;
  starts.sort((a, b) => a.cost - b.cost);

  // Alone, with a friend, or three together. Take the easiest start that
  // enough of them can make.
  const roll = rand();
  const want = roll < 0.45 ? 0 : roll < 0.8 ? 1 : 2;
  let first = starts[0];
  let others: Start[] = [];
  if (want)
    for (const s of starts.slice(0, 24)) {
      const found = companions(pod, w, s, want);
      if (found.length <= others.length) continue;
      [first, others] = [s, found];
      if (found.length === want) break;
    }
  startRunup(first.d, first.x, first.y, first.a);
  for (const o of others) {
    startRunup(o.d, o.x, o.y, o.a);
    o.d.pace = clamp(o.d.pathLen / o.d.len / (first.d.pathLen / first.d.len), 0.75, 1.5);
  }
  return true;
}

function enter(d: Dolphin, phase: Phase) {
  d.phase = phase;
  d.clock = 0;
  d.from = d.z;
}

export function stepPod(pod: Pod, w: PodWorld, dt: number): SeaEvent[] {
  const events: SeaEvent[] = [];
  const { dolphins, rand } = pod;
  const say = (type: SeaEvent["type"], d: Dolphin, x = d.x, y = d.y) => events.push({ type, x, y, a: d.a, len: d.len });

  // ---- wanting to leap -----------------------------------------------------
  if (!leaping(pod)) {
    const was = pod.nextLeap;
    pod.nextLeap -= dt;
    if (pod.nextLeap <= 0) {
      pod.looking += dt;
      // Look about four times a second.
      const due = was > 0 || Math.floor(pod.looking * 4) !== Math.floor((pod.looking - dt) * 4);
      if (due && !w.scrolling && lookForLeap(pod, w)) {
        pod.looking = 0;
        pod.nextLeap = 14 + 12 * rand();
      } else if (pod.looking > 20) {
        pod.looking = 0;
        pod.lane = null;
        pod.nextLeap = 6 + 6 * rand();
      }
    }
  }

  for (const d of dolphins) {
    const L = d.len;
    const x0 = d.x, y0 = d.y, z0 = d.z, a0 = d.a;
    d.clock += dt;
    d.breath -= dt;
    let effort = 0;

    if (d.phase === "cruise" || d.phase === "breathe") {
      steer(d, pod, w, dt);
      d.x += Math.cos(d.a) * d.v * dt;
      d.y += Math.sin(d.a) * d.v * dt;
      if (d.phase === "cruise") {
        const depth = -L * (0.28 + 0.07 * Math.sin(w.t * 0.23 + d.seed));
        d.z += (depth - d.z) * (1 - Math.exp(-dt * 0.9));
        // Beat a while, glide a while.
        effort = 0.12 + 0.38 * clamp(Math.sin((w.t * TAU) / 3.5 + d.seed) * 2 + 0.5, 0, 1);
        if (d.breath <= 0) enter(d, "breathe");
      } else {
        const u = Math.min(d.clock / BREATH, 1);
        const rise = Math.sin(Math.PI * u) ** 2;
        d.z = d.from * (1 - rise);
        effort = 0.4 * (1 - rise);
        if (u >= 0.45 && (d.clock - dt) / BREATH < 0.45) {
          // The blowhole sits a little behind the nose.
          say("breath", d, d.x - Math.cos(d.a) * L * 0.16, d.y - Math.sin(d.a) * L * 0.16);
        }
        if (u >= 1) {
          d.breath = 12 + 8 * rand();
          enter(d, "cruise");
        }
      }
    } else if (d.phase === "runup") {
      const left = d.pathLen - d.along;
      const last = L * CLIMB;
      // Still time to call it off: text moved in, or the page is moving.
      if (left > L * 0.5 && (w.scrolling || !laneClear(d.ox, d.oy, laneHeading(d), L, w))) {
        enter(d, "cruise");
        pod.nextLeap = Math.min(pod.nextLeap, 3);
      } else {
        const u = clamp(1 - left / last, 0, 1);
        const want = left > last ? L * 0.95 * d.pace : L * Math.sqrt(0.95 ** 2 + (FORWARD ** 2 - 0.95 ** 2) * u);
        d.v = u > 0 ? Math.max(d.v, want) : d.v + (want - d.v) * Math.min(1, dt * 2.5);
        d.along = Math.min(d.along + d.v * dt, d.pathLen);
        onPath(d);
        const n = clamp(1 - (d.pathLen - d.along) / last, 0, 1);
        if (n > 0) {
          const s = Math.tan(LAUNCH) * last;
          d.z = (2 * n * n * n - 3 * n * n + 1) * d.from + (n * n * n - n * n) * s;
        } else d.from = d.z;
        effort = 0.55 + 0.45 * u;
        if (d.z > -L * 0.1 && z0 <= -L * 0.1 && n > 0.5) say("bulge", d, d.ox, d.oy);
        if (d.along >= d.pathLen) {
          d.a = laneHeading(d);
          d.x = d.ox;
          d.y = d.oy;
          d.z = 0;
          d.v = L * FORWARD;
          enter(d, "air");
          say("exit", d);
        }
      }
    } else if (d.phase === "air") {
      // Nothing to push against: a thrown stone.
      const t = d.clock;
      d.x = d.ox + Math.cos(d.a) * d.v * t;
      d.y = d.oy + Math.sin(d.a) * d.v * t;
      d.z = L * (UPWARD * t - 0.5 * GRAVITY * t * t);
      if (d.z <= 0) {
        d.z = 0;
        enter(d, "reenter");
        say("entry", d);
      }
    } else {
      // Under again: keep the line, let the water take the speed.
      const u = Math.min(d.clock / SETTLE, 1);
      d.v += (L * CRUISE * 1.6 - d.v) * Math.min(1, dt * 2);
      d.x += Math.cos(d.a) * d.v * dt;
      d.y += Math.sin(d.a) * d.v * dt;
      d.z -= L * UPWARD * (1 - u) ** 3 * dt;
      effort = 0.3 * u;
      if (u >= 1) {
        d.breath = Math.max(d.breath, 5);
        enter(d, "cruise");
      }
    }

    // ---- the body --------------------------------------------------------
    const over = Math.hypot(d.x - x0, d.y - y0);
    if (d.phase === "air") d.pitch = Math.atan2(UPWARD - GRAVITY * d.clock, FORWARD);
    else if (over > 1e-4) d.pitch = Math.atan2(d.z - z0, over);
    const bank =
      d.phase === "air"
        ? Math.sin(d.seed) * 0.4 * Math.min(d.clock, 1)
        : d.phase === "reenter"
          ? d.roll * 0.96
          : clamp((wrap(d.a - a0) / dt) * 0.6, -0.5, 0.5);
    d.roll += (bank - d.roll) * Math.min(1, dt * 4);
    d.beat += (effort - d.beat) * Math.min(1, dt * 5);
    d.ph = (d.ph + dt * TAU * (0.9 + 1.7 * d.beat)) % (TAU * 1000);
    leaveTrail(d);
    layBody(d);

    const far = Math.max(w.W, w.H) * 0.6;
    if (d.x < -far || d.x > w.W + far || d.y < -far || d.y > w.H + far) comeBack(d, pod, w);
  }
  return events;
}

/** Where a cruising dolphin turns: its wander, the pod, the walls, the text. */
function steer(d: Dolphin, pod: Pod, w: PodWorld, dt: number) {
  const L = d.len;
  const want = d.a + (Math.sin(w.t * 0.31 + d.seed) * 0.6 + Math.sin(w.t * 0.137 + d.seed * 2.3) * 0.9) * 0.35;
  let dx = Math.cos(want);
  let dy = Math.sin(want) * 0.8; // Mostly across the screen, where they look best.
  let speed = L * (d.phase === "breathe" ? 0.8 : CRUISE);

  let cx = 0, cy = 0, n = 0;
  for (const o of pod.dolphins) {
    if (o === d) continue;
    const ex = o.x - d.x, ey = o.y - d.y;
    // Room now, and where both will be shortly: they turn too slowly to wait.
    const vx = Math.cos(o.a) * o.v - Math.cos(d.a) * d.v, vy = Math.sin(o.a) * o.v - Math.sin(d.a) * d.v;
    const keep = L * 1.05;
    for (const ahead of [0, 0.8, 1.6]) {
      const qx = ex + vx * ahead, qy = ey + vy * ahead;
      const dist = Math.hypot(qx, qy) || 1;
      if (dist >= keep) continue;
      const push = ((keep - dist) / keep) * (ahead ? 3 : 4);
      dx -= (qx / dist) * push;
      dy -= (qy / dist) * push;
      // Coming up behind someone: ease off.
      if (ex * Math.cos(d.a) + ey * Math.sin(d.a) > 0) speed *= 0.9;
    }
    dx += (Math.cos(o.a) * 0.6) / (pod.dolphins.length - 1);
    dy += (Math.sin(o.a) * 0.6) / (pod.dolphins.length - 1);
    cx += ex;
    cy += ey;
    n++;
  }
  if (n) {
    const gap = Math.hypot(cx / n, cy / n);
    const pull = clamp(gap / (L * 2) - 0.3, 0, 2) * 1.1;
    dx += (cx / n / (gap || 1)) * pull;
    dy += (cy / n / (gap || 1)) * pull;
    // Fall behind, hurry up.
    if (gap > L * 2) speed *= 1 + clamp(gap / (L * 2) - 1, 0, 1) * 0.8;
  }

  // Soft walls: they may drift just off screen, then come back.
  const mx = L * 0.4, my = -L * 0.2, soft = L;
  dx += clamp((-mx - d.x) / soft + 1, 0, 2.5) * (d.x < soft - mx ? 1.4 : 0);
  dx -= clamp((d.x - w.W - mx) / soft + 1, 0, 2.5) * (d.x > w.W + mx - soft ? 1.4 : 0);
  dy += clamp((-my - d.y) / soft + 1, 0, 2.5) * (d.y < soft - my ? 1.4 : 0);
  dy -= clamp((d.y - w.H - my) / soft + 1, 0, 2.5) * (d.y > w.H + my - soft ? 1.4 : 0);

  const [px, py] = avoidance(d.x, d.y, w.avoid, L * 0.3);
  dx += clamp(px, -2, 2) * 1.2;
  dy += clamp(py, -2, 2) * 1.2;

  // Off to line up for a leap: that matters more than the rest.
  if (pod.lane && d.phase === "cruise") {
    const { x, y, a } = pod.lane;
    const sx = x - Math.cos(a) * L * LINE_UP - d.x, sy = y - Math.sin(a) * L * LINE_UP - d.y;
    const gap = Math.hypot(sx, sy) || 1;
    // Head for a point further back, so it's already turned when it gets there.
    const back = Math.min(gap * 0.6, L * 1.2);
    const tx = sx - Math.cos(a) * back, ty = sy - Math.sin(a) * back;
    const tg = Math.hypot(tx, ty) || 1;
    dx = dx * 0.35 + (tx / tg) * 1.6;
    dy = dy * 0.35 + (ty / tg) * 1.6;
    speed *= 1.6;
  }

  const turn = clamp(wrap(Math.atan2(dy, dx) - d.a) * 1.5, -0.9, 0.9);
  d.a = wrap(d.a + turn * dt);
  d.v += (speed - d.v) * Math.min(1, dt * 1.2);
}

/** Put the nose on the run-up's curve. */
function onPath(d: Dolphin) {
  let left = d.along;
  for (let i = 1; i < CURVE; i++) {
    const ax = d.path[i * 2 - 2], ay = d.path[i * 2 - 1];
    const ex = d.path[i * 2] - ax, ey = d.path[i * 2 + 1] - ay;
    const seg = Math.hypot(ex, ey) || 1e-6;
    if (left <= seg || i === CURVE - 1) {
      const k = Math.min(left / seg, 1);
      d.x = ax + ex * k;
      d.y = ay + ey * k;
      d.a = Math.atan2(ey, ex);
      return;
    }
    left -= seg;
  }
}

/** Remember where the nose has been, every fiftieth of a body length. */
function leaveTrail(d: Dolphin) {
  const t = d.trail;
  if (Math.hypot(d.x - t[0], d.y - t[1], d.z - t[2]) < d.len * 0.02) return;
  t.copyWithin(3, 0, (TRAIL - 1) * 3);
  t[0] = d.x;
  t[1] = d.y;
  t[2] = d.z;
  d.trailN = Math.min(d.trailN + 1, TRAIL);
}

/** A straight level trail behind the nose: a dolphin that just arrived. */
function layTrail(d: Dolphin) {
  for (let i = 0; i < TRAIL; i++) {
    d.trail[i * 3] = d.x - Math.cos(d.a) * d.len * 0.02 * i;
    d.trail[i * 3 + 1] = d.y - Math.sin(d.a) * d.len * 0.02 * i;
    d.trail[i * 3 + 2] = d.z;
  }
  d.trailN = TRAIL;
  layBody(d);
}

/** Lay the spine along the trail, evenly spaced, nose first. */
function layBody(d: Dolphin) {
  const { spine: s, trail: t } = d;
  const seg = d.len / (SPINE - 1);
  let px = d.x, py = d.y, pz = d.z;
  s[0] = px;
  s[1] = py;
  s[2] = pz;
  let k = 1;
  let need = seg;
  for (let i = 0; i < d.trailN && k < SPINE; i++) {
    const qx = t[i * 3], qy = t[i * 3 + 1], qz = t[i * 3 + 2];
    let dist = Math.hypot(qx - px, qy - py, qz - pz);
    while (dist >= need && k < SPINE) {
      const u = need / dist;
      px += (qx - px) * u;
      py += (qy - py) * u;
      pz += (qz - pz) * u;
      s[k * 3] = px;
      s[k * 3 + 1] = py;
      s[k * 3 + 2] = pz;
      k++;
      dist -= need;
      need = seg;
    }
    need -= dist;
    px = qx;
    py = qy;
    pz = qz;
  }
  // A trail cut short: carry on straight back.
  for (; k < SPINE; k++) {
    s[k * 3] = s[k * 3 - 3] - Math.cos(d.a) * seg;
    s[k * 3 + 1] = s[k * 3 - 2] - Math.sin(d.a) * seg;
    s[k * 3 + 2] = s[k * 3 - 1];
  }
}

/** A scroll left it far behind: it swims in again from the side, underwater. */
function comeBack(d: Dolphin, pod: Pod, w: PodWorld) {
  const friend = pod.dolphins.find((o) => o !== d && o.x > -o.len * 2 && o.x < w.W + o.len * 2 && o.y > 0 && o.y < w.H);
  const right = friend ? friend.x > w.W / 2 : pod.rand() < 0.5;
  d.x = right ? w.W + d.len * 1.6 : -d.len * 1.6;
  d.y = clamp(friend ? friend.y : w.H * (0.3 + 0.5 * pod.rand()), w.H * 0.15, w.H * 0.9);
  // Keep clear of anyone who came back just before.
  if (pod.dolphins.some((o) => o !== d && Math.hypot(o.x - d.x, o.y - d.y) < d.len * 0.6)) d.y += d.len * 0.8;
  d.a = right ? Math.PI : 0;
  d.z = -d.len * 0.3;
  d.v = d.len * CRUISE;
  d.pitch = 0;
  d.roll = 0;
  enter(d, "cruise");
  layTrail(d);
}
