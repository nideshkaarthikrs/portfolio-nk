/**
 * Flavoland's boat: a small wooden cargo boat, sacks and crates aboard, that
 * drifts across open water below the project. Its path is pure; its body is
 * built once, 100 units long, bow toward +x, z up, the waterline at z = 0.
 */
import { createSolid, sculptor, type Ink, type Paint, type Sculptor } from "./solid";
import { clamp } from "./swim";

export type Lane = { x: number; y: number; w: number; h: number };
/** Where it is on screen, css px; which way it points; and how it rides the swell. */
export type BoatPose = { x: number; y: number; len: number; turn: number; bob: number; roll: number; pitch: number };

/** Width over length. */
export const BEAM = 0.36;
export const boatLength = (W: number) => (W < 700 ? 104 : 150);
/** Seconds out of sight between crossings. */
const REST = 6;

/** Where the boat is after sailing `t` seconds along a lane. Moored, it holds still. */
export function boatAt(lane: Lane, W: number, t: number, moored = false): BoatPose {
  const len = boatLength(W), mid = lane.y + lane.h / 2;
  if (moored) return { x: W * 0.62, y: mid, len, turn: 0, bob: 0, roll: 0, pitch: 0 };
  const speed = clamp(W / 24, 28, 60), round = W + len * 2 + speed * REST;
  const x = -len + ((t * speed) % round);
  // A slow weave inside the lane, never wider than leaves room for the hull.
  const room = Math.max(0, lane.h / 2 - (len * BEAM) / 2 - len * 0.05 - 2) * 0.6;
  const y = mid + room * Math.sin(t * 0.23);
  const turn = Math.atan2(room * 0.23 * Math.cos(t * 0.23), speed) + 0.03 * Math.sin(t * 0.5);
  return {
    x, y, len, turn,
    bob: 1.1 * Math.sin(t * 1.7) + 0.6 * Math.sin(t * 2.9 + 1),
    roll: 0.05 * Math.sin(t * 1.3),
    pitch: 0.025 * Math.sin(t * 1.1 + 1),
  };
}

// ---- the body ----------------------------------------------------------------
const hex = (h: string): Ink => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Ink;
const mix = (a: Ink, b: Ink, t: number): Ink => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const BLUE = hex("#1f5f8b"), CREAM = hex("#efe3c8"), RED = hex("#9c3a2a"), WOOD = hex("#9a6a42"), DARK = hex("#5a3a24");
const JUTE = hex("#c9a56b"), CRATE = hex("#c99a5e"), CHILLI = hex("#c8452c"), TURMERIC = hex("#e0a526");

/** Half its width and its depth along the length, u 0 (stern) .. 1 (bow). */
const halfWidth = (u: number) => 18 * Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.55;
const depth = (u: number) => 13 * Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.3;
/** The gunwale rises toward both ends. */
const sheer = (u: number) => 7 + 6 * (2 * u - 1) ** 4;

function hullPoint(u: number, v: number, k: number): Ink {
  const a = (v - 0.5) * Math.PI;
  return [(u - 0.5) * 100, halfWidth(u) * k * Math.sin(a), sheer(u) - depth(u) * k * Math.cos(a)];
}

/** An open box: four sides and a lid. */
function box(m: Sculptor, x: number, y: number, z: number, sx: number, sy: number, sz: number, paint: Paint) {
  const [x0, x1, y0, y1, z1] = [x - sx / 2, x + sx / 2, y - sy / 2, y + sy / 2, z + sz];
  m.sheet(4, 1, (u, v) => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, z1], paint);
  m.sheet(4, 1, (u, v) => [x0 + (x1 - x0) * u, y1, z + sz * v], paint);
  m.sheet(4, 1, (u, v) => [x0 + (x1 - x0) * u, y0, z + sz * v], paint);
  m.sheet(1, 4, (u, v) => [x1, y0 + (y1 - y0) * v, z + sz * u], paint);
  m.sheet(1, 4, (u, v) => [x0, y0 + (y1 - y0) * v, z + sz * u], paint);
}

export function buildBoat() {
  const s = createSolid(6000), m = sculptor(s);
  m.place(0, 0, 1, 0);
  // Outside: painted planks over a red bottom, a cream band at the top.
  m.finish(0.35);
  m.sheet(28, 14, (u, v) => hullPoint(u, v, 1), (u, v) => {
    const z = hullPoint(u, v, 1)[2], plank = Math.sin(v * Math.PI * 9) > 0.86 ? 0.82 : 1;
    const c = z < 0.3 ? RED : Math.abs(v - 0.5) > 0.4 ? CREAM : BLUE;
    return mix([0, 0, 0], c, plank);
  });
  // Inside: bare wood.
  m.finish(0.15);
  m.sheet(28, 12, (u, v) => hullPoint(u, v, 0.9), (_, v) => mix(WOOD, DARK, Math.sin(v * Math.PI * 9) > 0.8 ? 0.4 : 0));
  // The gunwale, joining them along the top.
  m.finish(0.3);
  for (const side of [0, 1])
    m.sheet(28, 1, (u, v) => {
      const a = hullPoint(u, side, 1), b = hullPoint(u, side, 0.9);
      return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v, a[2] + 0.6];
    }, DARK);
  // Floorboards, dry above the waterline.
  m.finish(0.1);
  m.sheet(16, 6, (u, v) => {
    const uu = 0.14 + u * 0.72;
    return [(uu - 0.5) * 100, (v - 0.5) * 2 * halfWidth(uu) * 0.7, 1.5];
  }, (_, v) => mix(WOOD, DARK, (v * 6) % 1 < 0.12 ? 0.5 : 0.1));
  // Cargo: crates amidships, sacks fore and aft.
  m.finish(0.2);
  const slats: Paint = (u, v) => mix(CRATE, DARK, (u * 4) % 1 < 0.14 || (v * 4) % 1 < 0.14 ? 0.45 : 0);
  box(m, -6, -6, 1.5, 15, 12, 9, slats);
  box(m, 9, 5, 1.5, 13, 11, 7, slats);
  box(m, -4, 7.5, 1.5, 10, 8, 6, slats);
  m.finish(0.05);
  const sack = (x: number, y: number, z: number, c: Ink, turn: number) => m.blob(x, y, z, 7, 5.2, 4.2, (_, uy, up) => mix(c, DARK, (Math.sin(uy * 30) > 0.7 ? 0.15 : 0) + Math.max(0, -up) * 0.3), turn, 7, 12);
  sack(24, -4, 5, JUTE, 0.3);
  sack(25, 5, 5, JUTE, -0.2);
  sack(31, 0, 8.5, CHILLI, 0.1);
  sack(-24, 3, 5, JUTE, -0.4);
  sack(-26, -5, 5, TURMERIC, 0.2);
  return s;
}
