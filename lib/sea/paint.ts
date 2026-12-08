/**
 * Painting the reef in Canvas2D, seen from above. The animals are drawn
 * every frame along their spines; the seabed is painted once.
 *
 * Everything is drawn in CSS px; callers set the context's scale.
 */
import { rng, type Animal } from "./swim";

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);

// Scratch buffers for the bent spine, sized for the longest spine.
const P = new Float32Array(32);
const N = new Float32Array(32);

/** The spine, with a travelling wave down the body, and its normals. */
function bend(f: Animal, amp: number, wave = 0.7) {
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

function smoothLine(c: C, pts: number[], start: boolean) {
  const n = pts.length / 2;
  if (start) c.moveTo(pts[0], pts[1]);
  else c.lineTo(pts[0], pts[1]);
  for (let i = 1; i < n - 1; i++)
    c.quadraticCurveTo(pts[i * 2], pts[i * 2 + 1], (pts[i * 2] + pts[i * 2 + 2]) / 2, (pts[i * 2 + 1] + pts[i * 2 + 3]) / 2);
  c.lineTo(pts[n * 2 - 2], pts[n * 2 - 1]);
}

/** A fish-shaped outline along the bent spine, widths given per spine point. */
function bodyPath(c: C, n: number, widths: number[], hw: number, nose: number) {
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

function tailPath(c: C, n: number, len: number, spread: number, swing: number, ph: number, fork = 0.5) {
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

function finPath(c: C, i: number, side: number, hw: number, w: number, len: number, spread: number, flap: number) {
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

function eyes(c: C, hw: number, r: number, color = "#0b1418") {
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
function shade(c: C, n: number, hw: number, ridge = 0.32, flank = 0.28) {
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

const FISH_W = [0.55, 0.92, 1, 0.92, 0.72, 0.45, 0.22];
const CLOWN_W = [0.6, 0.95, 1, 0.95, 0.78, 0.52, 0.3];
const SHARK_W = [0.35, 0.8, 1, 0.95, 0.8, 0.6, 0.42, 0.28, 0.16];

function paintTang(c: C, f: Animal, shadow: boolean, yellow: boolean) {
  const L = f.len;
  const hw = L * (yellow ? 0.2 : 0.16);
  const n = bend(f, L * 0.05);
  const body = yellow ? "#ffd21f" : "#2457e6";
  const fin = yellow ? "#ffc400" : "#ffcf1a";
  if (shadow) {
    tailPath(c, n, L * 0.3, 0.5, 0.4, f.ph);
    c.fill();
    bodyPath(c, n, FISH_W, hw, L * 0.08);
    c.fill();
    return;
  }
  c.fillStyle = fin;
  tailPath(c, n, L * 0.3, 0.5, 0.4, f.ph);
  c.fill();
  c.fillStyle = yellow ? "rgba(255,210,30,0.85)" : "rgba(30,70,200,0.85)";
  finPath(c, 2, 1, hw, 1, L * 0.2, 0.9, Math.sin(f.ph * 0.5) * 0.2);
  c.fill();
  finPath(c, 2, -1, hw, 1, L * 0.2, 0.9, Math.sin(f.ph * 0.5 + 1) * 0.2);
  c.fill();
  c.fillStyle = body;
  bodyPath(c, n, FISH_W, hw, L * 0.08);
  c.fill();
  c.save();
  bodyPath(c, n, FISH_W, hw, L * 0.08);
  c.clip();
  if (!yellow) {
    // The dark "palette" mark along the back.
    c.strokeStyle = "#0b1636";
    c.lineWidth = hw * 0.55;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(P[2], P[3]);
    for (let i = 2; i < n - 1; i++) c.lineTo(P[i * 2], P[i * 2 + 1]);
    c.stroke();
  }
  bodyPath(c, n, FISH_W, hw, L * 0.08);
  shade(c, n, hw, yellow ? 0.4 : 0.28);
  c.restore();
  eyes(c, hw, L * 0.03);
}

function paintClown(c: C, f: Animal, shadow: boolean) {
  const L = f.len;
  const hw = L * 0.19;
  const n = bend(f, L * 0.06);
  if (shadow) {
    bodyPath(c, n, CLOWN_W, hw, L * 0.06);
    c.fill();
    return;
  }
  c.fillStyle = "#ff8a1f";
  c.strokeStyle = "#1a0d05";
  c.lineWidth = L * 0.025;
  tailPath(c, n, L * 0.24, 0.6, 0.45, f.ph, 0.7);
  c.fill();
  c.stroke();
  for (const s of [1, -1]) {
    finPath(c, 2, s, hw, 1, L * 0.18, 0.8, Math.sin(f.ph * 0.7 + s) * 0.3);
    c.fill();
    c.stroke();
  }
  c.fillStyle = "#ff7614";
  bodyPath(c, n, CLOWN_W, hw, L * 0.06);
  c.fill();
  c.save();
  bodyPath(c, n, CLOWN_W, hw, L * 0.06);
  c.clip();
  // Three white bands, edged in black.
  for (const i of [1, 3, 5]) {
    const x = P[i * 2], y = P[i * 2 + 1];
    c.strokeStyle = "#140a04";
    c.lineWidth = L * 0.15;
    c.beginPath();
    c.moveTo(x + N[i * 2] * hw * 2, y + N[i * 2 + 1] * hw * 2);
    c.lineTo(x - N[i * 2] * hw * 2, y - N[i * 2 + 1] * hw * 2);
    c.stroke();
    c.strokeStyle = "#fbfbf5";
    c.lineWidth = L * 0.1;
    c.stroke();
  }
  bodyPath(c, n, CLOWN_W, hw, L * 0.06);
  shade(c, n, hw, 0.3);
  c.restore();
  eyes(c, hw, L * 0.04);
}

function paintShark(c: C, f: Animal, shadow: boolean) {
  const L = f.len;
  const hw = L * 0.07;
  const n = bend(f, L * 0.035, 0.55);
  const fill = shadow ? undefined : "#7b8993";
  const pect = (side: number) => {
    finPath(c, 2, side, hw, 1, L * 0.2, 1.15, Math.sin(f.ph * 0.4 + side) * 0.06);
  };
  if (shadow) {
    tailPath(c, n, L * 0.2, 0.55, 0.3, f.ph, 0.45);
    c.fill();
    pect(1);
    c.fill();
    pect(-1);
    c.fill();
    bodyPath(c, n, SHARK_W, hw, L * 0.07);
    c.fill();
    return;
  }
  c.fillStyle = "#6c7a84";
  tailPath(c, n, L * 0.2, 0.55, 0.3, f.ph, 0.45);
  c.fill();
  pect(1);
  c.fill();
  pect(-1);
  c.fill();
  c.fillStyle = fill!;
  bodyPath(c, n, SHARK_W, hw, L * 0.07);
  c.fill();
  c.save();
  bodyPath(c, n, SHARK_W, hw, L * 0.07);
  c.clip();
  bodyPath(c, n, SHARK_W, hw, L * 0.07);
  shade(c, n, hw, 0.22, 0.32);
  // Dorsal fin seen from above: a dark ridge.
  c.strokeStyle = "#3f4b53";
  c.lineWidth = hw * 0.35;
  c.beginPath();
  c.moveTo(P[4], P[5]);
  c.lineTo(P[6], P[7]);
  c.lineTo(P[8], P[9]);
  c.stroke();
  c.restore();
  // Black tips on the pectorals.
  c.fillStyle = "rgba(10,14,18,0.7)";
  for (const s of [1, -1]) {
    const i = 2;
    const back = Math.atan2(P[i * 2 + 3] - P[i * 2 + 1], P[i * 2 + 2] - P[i * 2]);
    const a = back - s * 1.15;
    const bx = P[i * 2] + N[i * 2] * hw * 0.8 * s + Math.cos(a) * L * 0.19;
    const by = P[i * 2 + 1] + N[i * 2 + 1] * hw * 0.8 * s + Math.sin(a) * L * 0.19;
    c.beginPath();
    c.arc(bx, by, L * 0.018, 0, TAU);
    c.fill();
  }
  eyes(c, hw, L * 0.012);
}

function paintRay(c: C, f: Animal, shadow: boolean) {
  const L = f.len;
  const n = bend(f, L * 0.04, 0.5);
  const hx = Math.cos(f.a), hy = Math.sin(f.a);
  const nx = -hy, ny = hx;
  const span = L * 0.55;
  const flap = Math.sin(f.ph);
  const s = span * (0.86 + 0.14 * flap);
  const back = L * 0.12 - flap * L * 0.04;
  const x = f.x, y = f.y;
  const body = () => {
    c.beginPath();
    c.moveTo(x + hx * L * 0.1, y + hy * L * 0.1);
    for (const side of [1, -1]) {
      // Leading edge out to the wingtip, trailing edge back to the tail.
      const tx = x + nx * s * side - hx * back, ty = y + ny * s * side - hy * back;
      const tail = [x - hx * L * 0.32, y - hy * L * 0.32];
      if (side === 1) {
        c.quadraticCurveTo(x + nx * s * 0.55 + hx * L * 0.08, y + ny * s * 0.55 + hy * L * 0.08, tx, ty);
        c.quadraticCurveTo(x + nx * s * 0.4 - hx * L * 0.3, y + ny * s * 0.4 - hy * L * 0.3, tail[0], tail[1]);
      } else {
        c.quadraticCurveTo(x - nx * s * 0.4 - hx * L * 0.3, y - ny * s * 0.4 - hy * L * 0.3, tx, ty);
        c.quadraticCurveTo(x - nx * s * 0.55 + hx * L * 0.08, y - ny * s * 0.55 + hy * L * 0.08, x + hx * L * 0.1, y + hy * L * 0.1);
      }
    }
    c.closePath();
  };
  const tailLine = () => {
    c.beginPath();
    c.moveTo(x - hx * L * 0.3, y - hy * L * 0.3);
    for (let i = 2; i < n; i++) c.lineTo(P[i * 2] - hx * L * 0.25, P[i * 2 + 1] - hy * L * 0.25);
  };
  if (shadow) {
    body();
    c.fill();
    return;
  }
  c.strokeStyle = "#1a2530";
  c.lineWidth = L * 0.012;
  c.lineCap = "round";
  tailLine();
  c.stroke();
  const g = c.createRadialGradient(x, y, L * 0.05, x, y, span);
  g.addColorStop(0, "#2e3e4f");
  g.addColorStop(1, "#16212c");
  c.fillStyle = g;
  body();
  c.fill();
  // White spots, fixed to the animal.
  c.save();
  body();
  c.clip();
  const r = rng(Math.floor(f.seed * 100));
  c.fillStyle = "rgba(240,246,250,0.85)";
  for (let i = 0; i < 26; i++) {
    const u = (r() - 0.5) * 1.6, v = r() * 0.5 - 0.25;
    const px = x + nx * s * u + hx * L * v, py = y + ny * s * u + hy * L * v;
    c.beginPath();
    c.arc(px, py, L * (0.008 + r() * 0.012), 0, TAU);
    c.fill();
  }
  c.strokeStyle = "rgba(255,255,255,0.18)";
  c.lineWidth = L * 0.05;
  c.beginPath();
  c.moveTo(x + hx * L * 0.08, y + hy * L * 0.08);
  c.lineTo(x - hx * L * 0.2, y - hy * L * 0.2);
  c.stroke();
  c.restore();
  // Head lobes.
  c.fillStyle = "#223241";
  c.beginPath();
  c.ellipse(x + hx * L * 0.12, y + hy * L * 0.12, L * 0.05, L * 0.07, f.a, 0, TAU);
  c.fill();
}

function paintTurtle(c: C, f: Animal, shadow: boolean) {
  const L = f.len;
  const hx = Math.cos(f.a), hy = Math.sin(f.a);
  const nx = -hy, ny = hx;
  const x = f.x - hx * L * 0.1, y = f.y - hy * L * 0.1;
  const stroke = Math.sin(f.ph);
  const flipper = (side: number, front: boolean) => {
    const ax = x + hx * L * (front ? 0.16 : -0.2) + nx * L * 0.2 * side;
    const ay = y + hy * L * (front ? 0.16 : -0.2) + ny * L * 0.2 * side;
    const sweep = front ? 0.5 + stroke * 0.55 : 0.2 + stroke * 0.2;
    const ang = f.a + side * (Math.PI / 2 + (front ? -0.2 : 0.6)) - side * sweep;
    const len = front ? L * 0.42 : L * 0.17;
    c.beginPath();
    c.ellipse(ax + Math.cos(ang) * len * 0.5, ay + Math.sin(ang) * len * 0.5, len * 0.5, len * (front ? 0.13 : 0.22), ang, 0, TAU);
  };
  const shell = () => {
    c.beginPath();
    c.ellipse(x, y, L * 0.36, L * 0.28, f.a, 0, TAU);
  };
  const head = () => {
    c.beginPath();
    c.ellipse(x + hx * L * 0.42, y + hy * L * 0.42, L * 0.1, L * 0.075, f.a, 0, TAU);
  };
  if (shadow) {
    for (const s of [1, -1]) {
      flipper(s, true);
      c.fill();
      flipper(s, false);
      c.fill();
    }
    shell();
    c.fill();
    head();
    c.fill();
    return;
  }
  c.fillStyle = "#8b7a4c";
  for (const s of [1, -1]) {
    flipper(s, true);
    c.fill();
    flipper(s, false);
    c.fill();
  }
  c.fillStyle = "#94845a";
  head();
  c.fill();
  const g = c.createRadialGradient(x - nx * L * 0.05, y - ny * L * 0.05, L * 0.04, x, y, L * 0.38);
  g.addColorStop(0, "#8c6f3a");
  g.addColorStop(0.7, "#5e4823");
  g.addColorStop(1, "#3e2f17");
  c.fillStyle = g;
  shell();
  c.fill();
  // Scutes: a central row and the side plates.
  c.save();
  shell();
  c.clip();
  c.strokeStyle = "rgba(230,205,150,0.55)";
  c.lineWidth = L * 0.012;
  c.translate(x, y);
  c.rotate(f.a);
  for (let i = -1; i <= 1; i++) {
    c.beginPath();
    const cx = i * L * 0.17;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU;
      const px = cx + Math.cos(a) * L * 0.09, py = Math.sin(a) * L * 0.08;
      if (k) c.lineTo(px, py);
      else c.moveTo(px, py);
    }
    c.closePath();
    c.stroke();
  }
  for (const s of [1, -1])
    for (let i = -1; i <= 1; i++) {
      c.beginPath();
      c.moveTo(i * L * 0.17 - L * 0.08, s * L * 0.08);
      c.lineTo(i * L * 0.17 - L * 0.1, s * L * 0.3);
      c.stroke();
    }
  c.restore();
  c.strokeStyle = "rgba(255,240,200,0.25)";
  c.lineWidth = L * 0.03;
  shell();
  c.stroke();
  // Head markings.
  c.fillStyle = "rgba(60,45,20,0.55)";
  const r = rng(Math.floor(f.seed * 50));
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.arc(x + hx * L * (0.38 + r() * 0.1) + nx * L * (r() - 0.5) * 0.08, y + hy * L * (0.38 + r() * 0.1) + ny * L * (r() - 0.5) * 0.08, L * 0.012, 0, TAU);
    c.fill();
  }
}

function paintJelly(c: C, f: Animal, shadow: boolean, night: number) {
  const L = f.len;
  const n = bend(f, L * 0.08, 0.9);
  const pulse = 1 + 0.09 * Math.sin(f.ph);
  const R = L * 0.3 * pulse;
  const x = f.x, y = f.y;
  if (shadow) {
    c.beginPath();
    c.arc(x, y, R, 0, TAU);
    c.fill();
    return;
  }
  // Trailing tentacles.
  c.strokeStyle = `rgba(230,200,255,${0.35 + 0.3 * night})`;
  c.lineWidth = Math.max(0.6, L * 0.012);
  for (let k = -3; k <= 3; k++) {
    c.beginPath();
    c.moveTo(x, y);
    for (let i = 1; i < n; i++) {
      const w = Math.sin(f.ph * 0.7 + i * 0.9 + k) * L * 0.03;
      c.lineTo(P[i * 2] + N[i * 2] * (k * R * 0.18 + w), P[i * 2 + 1] + N[i * 2 + 1] * (k * R * 0.18 + w));
    }
    c.stroke();
  }
  if (night > 0) {
    // Glow at night.
    const glow = c.createRadialGradient(x, y, 0, x, y, R * 2.6);
    glow.addColorStop(0, `rgba(140,240,255,${0.45 * night})`);
    glow.addColorStop(1, "rgba(140,240,255,0)");
    c.fillStyle = glow;
    c.beginPath();
    c.arc(x, y, R * 2.6, 0, TAU);
    c.fill();
  }
  const g = c.createRadialGradient(x, y, R * 0.1, x, y, R);
  g.addColorStop(0, `rgba(255,235,255,${0.75 + 0.2 * night})`);
  g.addColorStop(0.7, `rgba(220,170,255,${0.45 + 0.3 * night})`);
  g.addColorStop(1, "rgba(200,150,255,0.15)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, R, 0, TAU);
  c.fill();
  // Four rings, like a moon jelly.
  c.strokeStyle = `rgba(255,140,200,${0.55 + 0.3 * night})`;
  c.lineWidth = R * 0.08;
  for (let k = 0; k < 4; k++) {
    const a = f.a + (k / 4) * TAU + Math.PI / 4;
    c.beginPath();
    c.arc(x + Math.cos(a) * R * 0.33, y + Math.sin(a) * R * 0.33, R * 0.2, 0, TAU);
    c.stroke();
  }
  c.strokeStyle = "rgba(255,255,255,0.4)";
  c.lineWidth = R * 0.06;
  c.beginPath();
  c.arc(x, y, R * 0.94, 0, TAU);
  c.stroke();
}

/**
 * Draw the whole cast: shadows on the sand first, then the animals from the
 * deepest up. `night` (0..1) makes the jellyfish glow.
 */
export function paintCast(c: C, animals: Animal[], night: number) {
  const order = [...animals].sort((a, b) => b.z - a.z);
  // Shadows: offset by height above the sand.
  for (const f of order) {
    const lift = 1 - f.z;
    c.save();
    c.translate(6 + lift * 22, 10 + lift * 34);
    c.fillStyle = `rgba(0,20,30,${0.22 * (1 - night * 0.7)})`;
    paintOne(c, f, true, night);
    c.restore();
  }
  for (const f of order) {
    c.globalAlpha = clamp(1 - f.z * 0.28, 0.6, 1);
    paintOne(c, f, false, night);
  }
  c.globalAlpha = 1;
}

function paintOne(c: C, f: Animal, shadow: boolean, night: number) {
  switch (f.kind) {
    case "tang":
      return paintTang(c, f, shadow, false);
    case "yellowtang":
      return paintTang(c, f, shadow, true);
    case "clown":
      return paintClown(c, f, shadow);
    case "shark":
      return paintShark(c, f, shadow);
    case "ray":
      return paintRay(c, f, shadow);
    case "turtle":
      return paintTurtle(c, f, shadow);
    case "jelly":
      return paintJelly(c, f, shadow, night);
  }
}

