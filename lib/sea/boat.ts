/**
 * Flavoland's ship: a container ship, stacked high, that steams across the
 * open water below the project. Its path is pure; its body is built once,
 * 100 units long, bow toward +x, z up, the waterline at z = 0.
 */
import { createSolid, sculptor, type Ink, type Paint, type Sculptor } from "./solid";
import { clamp } from "./swim";

export type Lane = { x: number; y: number; w: number; h: number };
/** Where it is on screen, css px; which way it points; and how it rides the swell. */
export type BoatPose = { x: number; y: number; len: number; turn: number; bob: number; roll: number; pitch: number };

/** Width over length. */
export const BEAM = 0.23;
export const boatLength = (W: number) => (W < 700 ? 128 : 200);
/** Seconds out of sight between crossings. */
const REST = 4;

/** Where the boat is after sailing `t` seconds along a lane. Moored, it holds still. */
export function boatAt(lane: Lane, W: number, t: number, moored = false): BoatPose {
  const len = boatLength(W), mid = lane.y + lane.h / 2;
  if (moored) return { x: W * 0.62, y: mid, len, turn: 0, bob: 0, roll: 0, pitch: 0 };
  const speed = clamp(W / 11, 40, 130), round = W + len * 2 + speed * REST;
  const x = -len + ((t * speed) % round);
  // A slow weave inside the lane, never wider than leaves room for the hull.
  const room = Math.max(0, lane.h / 2 - (len * BEAM) / 2 - len * 0.05 - 2) * 0.6;
  const y = mid + room * Math.sin(t * 0.23);
  const turn = Math.atan2(room * 0.23 * Math.cos(t * 0.23), speed) + 0.03 * Math.sin(t * 0.5);
  return {
    x, y, len, turn,
    // A big ship barely feels the swell.
    bob: 0.5 * Math.sin(t * 1.3) + 0.25 * Math.sin(t * 2.3 + 1),
    roll: 0.018 * Math.sin(t * 0.9),
    pitch: 0.008 * Math.sin(t * 0.8 + 1),
  };
}

// ---- the body ----------------------------------------------------------------
const hex = (h: string): Ink => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Ink;
const mix = (a: Ink, b: Ink, t: number): Ink => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const NAVY = hex("#1c2a3a"), RED = hex("#a3322a"), WHITE = hex("#eef1f2"), DECK = hex("#4c5a52"), GLASS = hex("#16222e"), BLACK = hex("#14181c");
const BOXES = ["#c23b2c", "#1f5fa8", "#e08a1e", "#2f8f5b", "#d6d0c2", "#7a2e8f", "#1d8a99", "#b8452f"].map(hex);

/** Half its beam along the length, u 0 (stern) .. 1 (bow): a full stern, a long pointed bow. */
const halfWidth = (u: number) => 11.2 * (u < 0.1 ? 0.78 + 0.22 * (u / 0.1) : u > 0.7 ? Math.max(0, Math.cos(((u - 0.7) / 0.3) * (Math.PI / 2))) ** 0.65 : 1);
/** The deck rises a little toward the bow. */
const deckAt = (u: number) => 6 + 2.5 * smooth(0.75, 1, u);
const DRAFT = 9.5;

/** Boxy in section, as real hulls are. v runs from one side of the deck, under the keel, to the other. */
function hullPoint(u: number, v: number): Ink {
  const a = (v - 0.5) * Math.PI, sa = Math.sin(a), ca = Math.cos(a);
  return [(u - 0.5) * 100, halfWidth(u) * Math.sign(sa) * Math.abs(sa) ** 0.35, deckAt(u) - DRAFT * Math.abs(ca) ** 0.35 * (u > 0.85 ? 1 - (u - 0.85) * 2 : 1)];
}

/** A closed-topped box: four sides and a lid. */
function box(m: Sculptor, x: number, y: number, z: number, sx: number, sy: number, sz: number, paint: Paint) {
  const [x0, x1, y0, y1, z1] = [x - sx / 2, x + sx / 2, y - sy / 2, y + sy / 2, z + sz];
  m.sheet(4, 1, (u, v) => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, z1], paint);
  m.sheet(4, 1, (u, v) => [x0 + (x1 - x0) * u, y1, z + sz * v], paint);
  m.sheet(4, 1, (u, v) => [x0 + (x1 - x0) * u, y0, z + sz * v], paint);
  m.sheet(1, 4, (u, v) => [x1, y0 + (y1 - y0) * v, z + sz * u], paint);
  m.sheet(1, 4, (u, v) => [x0, y0 + (y1 - y0) * v, z + sz * u], paint);
}

export function buildBoat() {
  const s = createSolid(12000), m = sculptor(s);
  m.place(0, 0, 1, 0);
  // The hull: red below the waterline, a white boot-top, dark above.
  m.finish(0.4);
  m.sheet(36, 16, hullPoint, (u, v) => {
    const z = hullPoint(u, v)[2];
    return z < 0.5 ? RED : z < 1.5 ? WHITE : NAVY;
  });
  // The transom closes the stern.
  m.sheet(1, 16, (r, v) => {
    const p = hullPoint(0, v);
    return [p[0], p[1] * r, deckAt(0) + (p[2] - deckAt(0)) * r];
  }, (_, v) => (hullPoint(0, v)[2] < 0.5 ? RED : NAVY));
  // The deck.
  m.finish(0.15);
  m.sheet(30, 2, (u, v) => [(u - 0.5) * 100, (v - 0.5) * 2 * halfWidth(u) * 0.98, deckAt(u) + 0.1], DECK);
  // Containers, four across, stacked two and three high, every one a colour of its own.
  m.finish(0.3);
  let n = 0;
  for (const [x, high] of [[-22, 3], [-9, 3], [4, 3], [17, 2], [29, 2]] as const)
    for (let row = 0; row < 4; row++)
      for (let level = 0; level < high - (row === 0 || row === 3 ? (x > 20 ? 1 : 0) : 0); level++) {
        const c = BOXES[(n++ * 5 + row * 3 + level) % BOXES.length];
        const ribbed: Paint = (u) => mix(c, BLACK, (u * 7) % 1 < 0.18 ? 0.25 : 0);
        box(m, x, (row - 1.5) * 4.9, deckAt(0.5) + level * 4.1, 12, 4.6, 4, ribbed);
      }
  // The bridge at the stern: white decks, a band of windows, wings out to the sides, a funnel behind.
  m.finish(0.35);
  const at = deckAt(0);
  box(m, -38, 0, at, 9, 17, 15, WHITE);
  box(m, -38, 0, at + 11.5, 9.3, 17.3, 1.8, GLASS);
  box(m, -35.5, 0, at + 13.2, 3.5, 22.4, 1.2, WHITE);
  box(m, -44, 0, at, 4, 12, 7, WHITE);
  m.finish(0.25);
  box(m, -43.5, 0, at + 7, 4, 5, 9, RED);
  box(m, -43.5, 0, at + 16, 4.1, 5.1, 1.6, BLACK);
  return s;
}
