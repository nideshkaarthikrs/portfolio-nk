/**
 * Brushes shared by everything painted on the reef: bodies that bend along a
 * spine, fins, tails, shading.
 */
import type { Animal } from "./swim";

export type C = CanvasRenderingContext2D;
export const TAU = Math.PI * 2;
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);

// Scratch buffers for the bent spine, sized for the longest spine.
export const P = new Float32Array(32);
export const N = new Float32Array(32);

/** The spine, with a travelling wave down the body, and its normals. */
export function bend(f: Animal, amp: number, wave = 0.7) {
  const n = f.spine.length / 2;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let tx = f.spine[a * 2] - f.spine[b * 2];
    let ty = f.spine[a * 2 + 1] - f.spine[b * 2 + 1];
    const d = Math.hypot(tx, ty) || 1;
    tx /= d;
    ty /= d;
    N[i * 2] = -ty;
    N[i * 2 + 1] = tx;
    const u = i / (n - 1);
    const off = Math.sin(f.ph - i * wave) * amp * (0.1 + Math.pow(u, 1.5) * 1.5);
    P[i * 2] = f.spine[i * 2] - ty * off;
    P[i * 2 + 1] = f.spine[i * 2 + 1] + tx * off;
  }
  return n;
}

export function smoothLine(c: C, pts: number[], start: boolean) {
  const n = pts.length / 2;
  if (start) c.moveTo(pts[0], pts[1]);
  else c.lineTo(pts[0], pts[1]);
  for (let i = 1; i < n - 1; i++)
    c.quadraticCurveTo(pts[i * 2], pts[i * 2 + 1], (pts[i * 2] + pts[i * 2 + 2]) / 2, (pts[i * 2 + 1] + pts[i * 2 + 3]) / 2);
  c.lineTo(pts[n * 2 - 2], pts[n * 2 - 1]);
}

/** A fish-shaped outline along the bent spine, widths given per spine point. */
export function bodyPath(c: C, n: number, widths: number[], hw: number, nose: number) {
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0; i < n; i++) {
    const w = hw * widths[i];
    left.push(P[i * 2] + N[i * 2] * w, P[i * 2 + 1] + N[i * 2 + 1] * w);
    right.unshift(P[i * 2] - N[i * 2] * w, P[i * 2 + 1] - N[i * 2 + 1] * w);
  }
  const hx = P[0] - P[2], hy = P[1] - P[3];
  const hd = Math.hypot(hx, hy) || 1;
  const nx = P[0] + (hx / hd) * nose, ny = P[1] + (hy / hd) * nose;
  c.beginPath();
  smoothLine(c, left, true);
  smoothLine(c, right, false);
  c.quadraticCurveTo(nx - N[0] * hw * 0.45, ny - N[1] * hw * 0.45, nx, ny);
  c.quadraticCurveTo(nx + N[0] * hw * 0.45, ny + N[1] * hw * 0.45, left[0], left[1]);
  c.closePath();
}

export function tailPath(c: C, n: number, len: number, spread: number, swing: number, ph: number, fork = 0.5) {
  const li = n - 1;
  const bx = P[li * 2], by = P[li * 2 + 1];
  const ta = Math.atan2(P[li * 2 + 1] - P[li * 2 - 1], P[li * 2] - P[li * 2 - 2]) + Math.sin(ph - n * 0.7 - 0.4) * swing;
  const a1 = ta + spread, a2 = ta - spread;
  c.beginPath();
  c.moveTo(bx, by);
  c.quadraticCurveTo(bx + Math.cos(ta + spread * 1.4) * len * 0.5, by + Math.sin(ta + spread * 1.4) * len * 0.5, bx + Math.cos(a1) * len, by + Math.sin(a1) * len);
  c.quadraticCurveTo(bx + Math.cos(ta) * len * fork, by + Math.sin(ta) * len * fork, bx + Math.cos(a2) * len, by + Math.sin(a2) * len);
  c.quadraticCurveTo(bx + Math.cos(ta - spread * 1.4) * len * 0.5, by + Math.sin(ta - spread * 1.4) * len * 0.5, bx, by);
  c.closePath();
  return ta;
}

export function finPath(c: C, i: number, side: number, hw: number, w: number, len: number, spread: number, flap: number) {
  const bx = P[i * 2] + N[i * 2] * hw * w * 0.8 * side;
  const by = P[i * 2 + 1] + N[i * 2 + 1] * hw * w * 0.8 * side;
  const back = Math.atan2(P[i * 2 + 3] - P[i * 2 + 1], P[i * 2 + 2] - P[i * 2]);
  const a = back - side * (spread + flap);
  const ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len;
  const ox = -Math.sin(a) * len * 0.36, oy = Math.cos(a) * len * 0.36;
  c.beginPath();
  c.moveTo(bx, by);
  c.quadraticCurveTo((bx + ex) / 2 + ox * side, (by + ey) / 2 + oy * side, ex, ey);
  c.quadraticCurveTo((bx + ex) / 2 - ox * 0.4 * side, (by + ey) / 2 - oy * 0.4 * side, bx, by);
  c.closePath();
}

export function eyes(c: C, hw: number, r: number, color = "#0b1418") {
  const hx = P[0] - P[2], hy = P[1] - P[3];
  const hd = Math.hypot(hx, hy) || 1;
  c.fillStyle = color;
  for (const s of [1, -1]) {
    c.beginPath();
    c.arc(P[0] + (hx / hd) * r * 1.5 + N[0] * hw * 0.55 * s, P[1] + (hy / hd) * r * 1.5 + N[1] * hw * 0.55 * s, r, 0, TAU);
    c.fill();
  }
}

/** Soft roundness: dark flanks, a light ridge along the back. */
export function shade(c: C, n: number, hw: number, ridge = 0.32, flank = 0.28) {
  c.lineCap = "round";
  c.lineJoin = "round";
  c.strokeStyle = `rgba(0,10,20,${flank})`;
  c.lineWidth = hw * 0.45;
  c.stroke();
  c.strokeStyle = `rgba(255,255,255,${ridge})`;
  c.lineWidth = hw * 0.4;
  c.beginPath();
  c.moveTo(P[0], P[1]);
  for (let i = 1; i < Math.min(n - 1, 5); i++) c.lineTo(P[i * 2], P[i * 2 + 1]);
  c.stroke();
}
