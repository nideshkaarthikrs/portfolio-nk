/**
 * Where each swimmer is and how it's holding itself, packed for the
 * graphics card: one row per animal, grouped by kind.
 */
import { clamp, type Animal, type Kind } from "./swim";
import { KINDS } from "./swimmer-mesh";

/** Points sent along each spine. */
export const JOINTS = 6;
/** spine 12; height, length, phase, mood; hue turn, shown, seed, spare. */
export const INSTANCE = JOINTS * 2 + 8;
const MOST = 80;

export type Shoal = { data: Float32Array; count: number; groups: Record<Kind, { first: number; count: number }>; box: [number, number, number, number] };

const data = new Float32Array(MOST * INSTANCE);

/** How far round the colour wheel each variety sits from the painted one. */
const TURNS: Partial<Record<Kind, number[]>> = { jelly: [0, 1.95, 1.15], parrot: [0, 2.6, -0.75], anthias: [0, 0.22, -0.2] };

/** How high off the sand it swims, px. */
export const heightOf = (f: Animal) => 12 + (1 - f.z) * 48 + (f.kind === "jelly" ? f.len * 0.3 : f.kind === "angel" || f.kind === "butterfly" ? f.len * 0.25 : f.len * 0.08);

/** `night` 0..1 brings the jellyfish up from the deep. */
export function layOut(animals: Animal[], W: number, H: number, night: number): Shoal {
  const groups = {} as Shoal["groups"];
  const box: Shoal["box"] = [Infinity, Infinity, -Infinity, -Infinity];
  let n = 0;
  for (const kind of KINDS) {
    const first = n;
    let which = 0;
    for (const f of animals) {
      if (f.kind !== kind || n >= MOST) continue;
      const turns = TURNS[kind] ?? [0], turn = turns[which++ % turns.length];
      const shown = f.nocturnal ? clamp(night, 0, 1) : 1, reach = f.len * 1.3;
      if (shown < 0.02 || f.x < -reach || f.x > W + reach || f.y < -reach || f.y > H + reach) continue;
      const o = n++ * INSTANCE, points = f.spine.length / 2;
      for (let j = 0; j < JOINTS; j++) {
        const at = (j / (JOINTS - 1)) * (points - 1), i = Math.min(Math.floor(at), points - 2), u = at - i;
        for (let c = 0; c < 2; c++) data[o + j * 2 + c] = f.spine[i * 2 + c] + (f.spine[i * 2 + 2 + c] - f.spine[i * 2 + c]) * u;
      }
      const high = heightOf(f) * (0.4 + 0.6 * shown);
      data.set([high, f.len, f.ph, f.mood, turn, shown, f.seed, 0], o + JOINTS * 2);
      // Its shadow falls away down and to the right.
      box[0] = Math.min(box[0], f.x - reach);
      box[1] = Math.min(box[1], f.y - reach);
      box[2] = Math.max(box[2], f.x + reach + high * 0.5);
      box[3] = Math.max(box[3], f.y + reach + high * 1.4);
    }
    groups[kind] = { first, count: n - first };
  }
  return { data, count: n, groups, box };
}
