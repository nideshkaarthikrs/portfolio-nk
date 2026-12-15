/**
 * Droplets thrown up by the dolphins: a flat list of thrown stones in the
 * same space as the pod (css px, z up). Eight floats each.
 */
import type { Dolphin, SeaEvent } from "./dolphins";
import { SPINE } from "./dolphins";

export const MAX_SPRAY = 512;
/** x, y, z, vx, vy, vz, size, life. */
export const STRIDE = 8;

export type Spray = { data: Float32Array; count: number; max: number };

export function createSpray(max = MAX_SPRAY): Spray {
  return { data: new Float32Array(max * STRIDE), count: 0, max };
}

function add(s: Spray, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number) {
  if (s.count >= s.max) return;
  s.data.set([x, y, z, vx, vy, vz, size, life], s.count * STRIDE);
  s.count++;
}

/** Throw up the water for something the pod just did. */
export function emit(s: Spray, e: SeaEvent, rand: () => number) {
  const L = e.len, fx = Math.cos(e.a), fy = Math.sin(e.a);
  if (e.type === "exit") {
    // Dragged out after it, along the way it's going.
    for (let i = 0; i < 80; i++) {
      const along = L * (0.3 + 1.3 * rand()), aside = L * (rand() - 0.5) * 0.9;
      const r = L * 0.07 * rand(), th = rand() * Math.PI * 2;
      add(s, e.x + Math.cos(th) * r, e.y + Math.sin(th) * r, 0, fx * along - fy * aside, fy * along + fx * aside, L * (0.6 + 1.5 * rand()), 0.9 + 2 * rand() ** 3, 2);
    }
  } else if (e.type === "entry") {
    // A crown, leaning forward.
    for (let i = 0; i < 170; i++) {
      const th = rand() * Math.PI * 2, out = L * (0.25 + 0.85 * rand()), r = L * 0.08;
      add(s, e.x + Math.cos(th) * r, e.y + Math.sin(th) * r, 0, Math.cos(th) * out + fx * L * 0.45, Math.sin(th) * out + fy * L * 0.45, L * (0.6 + 1.8 * rand() ** 1.4), 0.9 + 2.3 * rand() ** 3, 2);
    }
  } else if (e.type === "breath") {
    // A puff of mist, gone before it lands.
    for (let i = 0; i < 26; i++) {
      const th = rand() * Math.PI * 2, out = L * 0.28 * rand();
      add(s, e.x, e.y, L * 0.09, Math.cos(th) * out - fx * L * 0.1, Math.sin(th) * out - fy * L * 0.1, L * (0.5 + 0.7 * rand()), 0.8 + 0.8 * rand(), 0.35 + 0.35 * rand());
    }
  }
}

/** Water running off the back half of a dolphin in the air. */
export function shed(s: Spray, d: Dolphin, dt: number, rand: () => number) {
  if (d.phase !== "air" || rand() > 40 * dt) return;
  const i = Math.floor((SPINE - 1) * (0.45 + 0.55 * rand())) * 3;
  if (d.spine[i + 2] <= 0) return;
  const j = () => (rand() - 0.5) * d.len;
  add(s, d.spine[i] + j() * 0.06, d.spine[i + 1] + j() * 0.06, d.spine[i + 2], Math.cos(d.a) * d.v * 0.75 + j() * 0.2, Math.sin(d.a) * d.v * 0.75 + j() * 0.2, 0, 1 + rand(), 2);
}

export function stepSpray(s: Spray, gravity: number, dt: number) {
  const d = s.data;
  for (let i = 0; i < s.count; ) {
    const o = i * STRIDE;
    d[o + 5] -= gravity * dt;
    d[o] += d[o + 3] * dt;
    d[o + 1] += d[o + 4] * dt;
    d[o + 2] += d[o + 5] * dt;
    d[o + 7] -= dt;
    if (d[o + 2] < 0 || d[o + 7] <= 0) {
      s.count--;
      d.copyWithin(o, s.count * STRIDE, (s.count + 1) * STRIDE);
    } else i++;
  }
}

export function scrollSpray(s: Spray, dy: number) {
  for (let i = 0; i < s.count; i++) s.data[i * STRIDE + 1] -= dy;
}
