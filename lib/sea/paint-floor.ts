/**
 * Painting the seabed's residents. Each is drawn in its own little space, 100
 * units long, then placed. What never changes (shells, bodies, markings) is
 * painted once and kept; legs, arms and fins are drawn live.
 *
 * Seen from above, except the seahorse and the eels: nobody would know those
 * from the top, so they stand up like the sea fans around them.
 */
import { clamp, TAU, type C } from "./brush";
import { INK, type Dweller, type Floor } from "./floor-life";
import { rng } from "./swim";

type RGB = [number, number, number];
const rgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const css = (c: RGB, a = 1) => `rgba(${c.map(Math.round).join(",")},${a})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const WHITE: RGB = [255, 255, 255];
const DARK: RGB = [20, 12, 24];
const lighter = (h: string, t: number) => css(mix(rgb(h), WHITE, t));
const darker = (h: string, t: number) => css(mix(rgb(h), DARK, t));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const choose = <T,>(list: T[], h: number) => list[Math.min(list.length - 1, Math.floor(h * list.length))];

// ---- paint once, keep -------------------------------------------------------
const kept = new Map<string, HTMLCanvasElement>();
/** A picture `span` units across, centred, painted the first time it's needed. */
function picture(key: string, span: number, paint: (c: C) => void) {
  let p = kept.get(key);
  if (!p) {
    p = document.createElement("canvas");
    p.width = p.height = Math.ceil(span * 2.4);
    const c = p.getContext("2d")!;
    c.scale(2.4, 2.4);
    c.translate(span / 2, span / 2);
    c.lineCap = c.lineJoin = "round";
    paint(c);
    kept.set(key, p);
  }
  return p;
}
const stamp = (c: C, p: HTMLCanvasElement, span: number) => c.drawImage(p, -span / 2, -span / 2, span, span);

function ellipse(c: C, x: number, y: number, rx: number, ry: number, a = 0) {
  c.beginPath();
  c.ellipse(x, y, Math.max(rx, 0.01), Math.max(ry, 0.01), a, 0, TAU);
}
/** A limb that narrows as it goes: short strokes, each thinner than the last. */
function limb(c: C, pts: number[], from: number, to: number) {
  const n = pts.length / 2 - 1;
  for (let i = 0; i < n; i++) {
    c.lineWidth = from + (to - from) * (i / n);
    c.beginPath();
    c.moveTo(pts[i * 2], pts[i * 2 + 1]);
    c.lineTo(pts[i * 2 + 2], pts[i * 2 + 3]);
    c.stroke();
  }
}

// ---- crab -------------------------------------------------------------------
const CRABS = ["#ee3f24", "#ff6f1f", "#d92a52"];

function crabShell(c: C, col: string) {
  // Wide across, pointed at the sides, flat at the back.
  c.beginPath();
  c.moveTo(-9, -15);
  c.quadraticCurveTo(0, -18, 9, -15);
  c.quadraticCurveTo(20, -13, 26, -3);
  c.quadraticCurveTo(21, 9, 11, 14);
  c.quadraticCurveTo(0, 17, -11, 14);
  c.quadraticCurveTo(-21, 9, -26, -3);
  c.quadraticCurveTo(-20, -13, -9, -15);
  c.closePath();
  const g = c.createRadialGradient(-7, -8, 2, 0, 0, 27);
  g.addColorStop(0, lighter(col, 0.5));
  g.addColorStop(0.4, col);
  g.addColorStop(1, darker(col, 0.45));
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = darker(col, 0.55);
  c.lineWidth = 1;
  c.stroke();
  // The grooves and spots of the shell.
  c.strokeStyle = darker(col, 0.3);
  c.lineWidth = 1.1;
  for (const s of [1, -1]) {
    c.beginPath();
    c.moveTo(4 * s, -4);
    c.quadraticCurveTo(9 * s, 2, 6 * s, 9);
    c.stroke();
  }
  c.fillStyle = lighter(col, 0.6);
  for (const [x, y, r] of [[-13, -4, 1.5], [13, -4, 1.5], [-8, -9, 1.1], [8, -9, 1.1], [0, -1, 1.3], [-15, 2, 1], [15, 2, 1], [0, 7, 1]]) {
    ellipse(c, x, y, r, r);
    c.fill();
  }
  c.fillStyle = "rgba(255,255,255,0.4)";
  ellipse(c, -9, -8.5, 6, 2.4, -0.35);
  c.fill();
}

function claw(c: C, col: string, gape: number) {
  const g = c.createLinearGradient(-6, 0, 7, 0);
  g.addColorStop(0, lighter(col, 0.35));
  g.addColorStop(1, darker(col, 0.2));
  c.fillStyle = g;
  c.strokeStyle = darker(col, 0.5);
  c.lineWidth = 0.9;
  // The palm and its long finger, then the thumb that opens.
  c.beginPath();
  c.moveTo(-4, 3);
  c.bezierCurveTo(-10, -4, -8, -15, 0, -21);
  c.quadraticCurveTo(-2, -13, 1, -9);
  c.bezierCurveTo(8, -6, 6, 3, 1, 4);
  c.closePath();
  c.fill();
  c.stroke();
  c.save();
  c.translate(3.5, -7);
  c.rotate(0.12 + gape * 0.6);
  c.beginPath();
  c.moveTo(-2, 1);
  c.quadraticCurveTo(5, -4, -1, -13);
  c.quadraticCurveTo(-2, -6, -3.5, -2);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
}

function paintCrab(c: C, d: Dweller) {
  const col = choose(CRABS, d.hue);
  const up = d.alarm;
  const busy = d.state === "rest" ? 1 - up : 0;
  c.rotate(d.a);
  // Legs: four a side, stepping in alternate fours as it goes sideways.
  for (const s of [1, -1])
    for (let i = 0; i < 4; i++) {
      const step = Math.sin(d.ph + i * Math.PI + (s > 0 ? 0 : 1.2));
      const lift = Math.max(0, Math.cos(d.ph + i * Math.PI + (s > 0 ? 0 : 1.2)));
      const y = -6 + i * 5.6;
      const splay = (i - 1.2) * 6;
      const kx = s * (33 + step * 2), ky = y + splay * 0.5 - 4 - lift * 2;
      const fx = s * (46 + step * 5 - i * 1.6), fy = y + splay * 1.5 + 3;
      c.strokeStyle = darker(col, 0.28);
      limb(c, [s * 18, y, kx, ky], 4.6, 3.8);
      c.strokeStyle = darker(col, 0.08);
      limb(c, [kx, ky, (kx + fx) / 2 + s * 1.5, (ky + fy) / 2 - 1, fx, fy], 3.6, 1);
    }
  // Arms and claws: at rest it picks at the sand, one claw then the other.
  for (const s of [1, -1]) {
    const dab = busy * Math.max(0, Math.sin(d.clock * 3.1 + (s > 0 ? 0 : Math.PI))) * 5;
    const ex = s * (25 + up * 5), ey = -15 - up * 5;
    const hx = s * (20 + up * 9 - dab * 0.8), hy = -24 - up * 11 + dab * 0.7;
    c.strokeStyle = darker(col, 0.2);
    limb(c, [s * 15, -9, ex, ey, hx, hy], 6.4, 5);
    c.save();
    c.translate(hx, hy);
    c.rotate(s * (-0.28 + up * 0.5));
    c.scale(s * 1.05, 1.05);
    claw(c, col, clamp(up + 0.35 + 0.3 * Math.sin(d.clock * 2.2 + s), 0, 1));
    c.restore();
  }
  stamp(c, picture(`crab${col}`, 60, (k) => crabShell(k, col)), 60);
  // Eyes on stalks.
  for (const s of [1, -1]) {
    const ex = s * 6.5, ey = -20 - up * 2;
    c.strokeStyle = darker(col, 0.15);
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(s * 5, -14);
    c.lineTo(ex, ey);
    c.stroke();
    c.fillStyle = "#0d0b10";
    ellipse(c, ex, ey, 2.5, 2.5);
    c.fill();
    c.fillStyle = "#fff";
    ellipse(c, ex - 0.8, ey - 0.9, 0.8, 0.8);
    c.fill();
  }
}

// ---- seahorse ---------------------------------------------------------------
const HORSES = ["#ffc21a", "#ff5f92", "#9a6bff"];
// The line of its body, nape to tail tip, and how thick it is there. The tail
// curls round the stem at (0, 0).
const HORSE: [number, number, number][] = [
  [-1, -86, 5.5], [-6, -79, 5.2], [-6, -71, 6.6], [-1, -62, 9.4], [2, -53, 10.6], [0, -43, 8.8],
  [-5, -34, 6.2], [-8, -25, 4.8], [-7, -16, 3.9], [-2, -9, 3.2], [4, -8, 2.7], [7, -12, 2.2], [5, -16, 1.8], [2, -15, 1.4],
];

function horseLine() {
  const out: [number, number, number][] = [];
  for (let i = 0; i < HORSE.length - 1; i++) {
    const p = [HORSE[Math.max(i - 1, 0)], HORSE[i], HORSE[i + 1], HORSE[Math.min(i + 2, HORSE.length - 1)]];
    for (let k = 0; k < 6; k++) {
      const t = k / 6;
      const at = (n: 0 | 1 | 2) =>
        0.5 * (2 * p[1][n] + (p[2][n] - p[0][n]) * t + (2 * p[0][n] - 5 * p[1][n] + 4 * p[2][n] - p[3][n]) * t * t + (3 * p[1][n] - p[0][n] - 3 * p[2][n] + p[3][n]) * t * t * t);
      out.push([at(0), at(1), at(2)]);
    }
  }
  return out;
}

function horseBody(c: C, col: string) {
  c.translate(0, 50);
  const line = horseLine();
  const beads = (grow: number, dx: number, dy: number, style: string) => {
    c.fillStyle = style;
    for (const [x, y, r] of line) {
      ellipse(c, x + dx, y + dy, r * grow, r * grow);
      c.fill();
    }
  };
  const edge = darker(col, 0.5);
  // Little spines down its back.
  c.fillStyle = darker(col, 0.25);
  for (let i = 8; i < 60; i += 5) {
    const [x, y, r] = line[i], [x2, y2] = line[i + 1];
    const a = Math.atan2(y2 - y, x2 - x) + Math.PI / 2;
    c.beginPath();
    c.moveTo(x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.35);
    c.lineTo(x + Math.cos(a - 0.5) * r * 0.9, y + Math.sin(a - 0.5) * r * 0.9);
    c.lineTo(x + Math.cos(a + 0.5) * r * 0.9, y + Math.sin(a + 0.5) * r * 0.9);
    c.fill();
  }
  // Head: round cheek, long snout, a crown.
  const head = (grow: number, style: string) => {
    c.fillStyle = c.strokeStyle = style;
    ellipse(c, 4, -88, 8.2 + grow, 6.8 + grow, 0.15);
    c.fill();
    c.lineWidth = 4.6 + grow * 2;
    c.beginPath();
    c.moveTo(9, -86.5);
    c.lineTo(23, -82);
    c.stroke();
    c.lineWidth = 6 + grow * 2;
    c.beginPath();
    c.moveTo(23, -82.4);
    c.lineTo(24, -81.8);
    c.stroke();
  };
  beads(1, 0, 0, edge);
  head(0.9, edge);
  c.fillStyle = darker(col, 0.2);
  for (const [x, y, a] of [[-2, -93, -0.5], [1.5, -95, -0.15], [5, -94.5, 0.25]]) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.beginPath();
    c.moveTo(-1.8, 2);
    c.lineTo(0, -5);
    c.lineTo(1.8, 2);
    c.fill();
    c.restore();
  }
  beads(0.88, 0, 0, col);
  head(0, col);
  // Pale belly, lit back.
  for (const [x, y, r] of line.slice(10, 40)) {
    c.fillStyle = lighter(col, 0.55).replace(",1)", ",0.16)");
    ellipse(c, x + r * 0.3, y, r * 0.5, r * 0.5);
    c.fill();
  }
  // The bony rings.
  c.strokeStyle = darker(col, 0.35).replace(",1)", ",0.55)");
  for (let i = 10; i < line.length - 4; i += 3) {
    const [x, y, r] = line[i], [x2, y2] = line[i + 1];
    const a = Math.atan2(y2 - y, x2 - x) + Math.PI / 2;
    c.lineWidth = Math.max(0.5, r * 0.1);
    c.beginPath();
    c.moveTo(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85);
    c.quadraticCurveTo(x + (x2 - x) * 2, y + (y2 - y) * 2, x - Math.cos(a) * r * 0.85, y - Math.sin(a) * r * 0.85);
    c.stroke();
  }
  c.fillStyle = "rgba(255,255,255,0.4)";
  ellipse(c, 1, -91, 3.4, 1.8, -0.3);
  c.fill();
  ellipse(c, -2, -60, 1.8, 6, 0.4);
  c.fill();
  // Eye.
  c.fillStyle = "#fff6d8";
  ellipse(c, 6.5, -89, 2.8, 2.8);
  c.fill();
  c.fillStyle = "#15101c";
  ellipse(c, 6.9, -89, 1.8, 1.8);
  c.fill();
  c.fillStyle = "#fff";
  ellipse(c, 6.3, -89.7, 0.6, 0.6);
  c.fill();
}

function paintSeahorse(c: C, d: Dweller, t: number) {
  const col = choose(HORSES, d.hue);
  const sway = Math.sin(t * 0.9 + d.seed) * 0.07 + Math.sin(t * 0.37 + d.seed * 2) * 0.05;
  // The weed it holds.
  const r = rng(d.seed);
  for (let i = 0; i < 7; i++) {
    const x = i ? (r() - 0.5) * 26 : 1, tall = i ? 34 + r() * 46 : 62, lean = (r() - 0.5) * 16;
    const push = (sway * 60 + Math.sin(t * 0.8 + i) * 3) * (tall / 60);
    c.strokeStyle = r() > 0.5 ? "#2f8f3f" : "#58b04a";
    c.lineWidth = i ? 2.4 : 3;
    c.beginPath();
    c.moveTo(x, 4);
    c.quadraticCurveTo(x + lean * 0.3, -tall * 0.5, x + lean + push, -tall);
    c.stroke();
  }
  const turn = 1 - 2 * smooth(0.1, 0.9, d.alarm);
  c.rotate(sway * 0.8);
  c.scale((Math.cos(d.a) < 0 ? -1 : 1) * (Math.abs(turn) < 0.12 ? 0.12 : turn), 1 - d.alarm * 0.12);
  // The fin on its back never stops.
  c.fillStyle = lighter(col, 0.45).replace(",1)", ",0.75)");
  const flick = Math.sin(t * 17) * 1.6;
  c.beginPath();
  c.moveTo(-8, -59);
  c.quadraticCurveTo(-21 + flick, -57, -20 - flick, -47);
  c.quadraticCurveTo(-15, -43, -7, -43);
  c.closePath();
  c.fill();
  c.strokeStyle = darker(col, 0.15).replace(",1)", ",0.6)");
  c.lineWidth = 0.7;
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.moveTo(-8, -56 + i * 3.6);
    c.lineTo(-18 + (i % 2 ? flick : -flick) * 0.5, -55 + i * 3.4);
    c.stroke();
  }
  c.save();
  c.translate(0, -50);
  stamp(c, picture(`horse${col}`, 120, (k) => horseBody(k, col)), 120);
  c.restore();
}

// ---- octopus ----------------------------------------------------------------
function paintOctopus(c: C, d: Dweller, t: number) {
  const run = d.state === "flee" ? d.alarm * smooth(1.6, 0.5, d.clock) : 0;
  const sand = rgb("#d99a63"), red = rgb("#f0452c"), violet = rgb("#a8327a");
  const flush = clamp(0.62 + 0.3 * Math.sin(t * 0.22 + d.seed) + d.alarm * 0.8, 0, 1);
  const base = mix(sand, d.hue > 0.6 ? violet : red, flush);
  const body = css(base), edge = css(mix(base, DARK, 0.42)), glow = css(mix(base, WHITE, 0.45));
  c.rotate(d.a);
  // Eight arms, spread and curling at rest, streaming behind on the run.
  const r = rng(d.seed + 5);
  for (let pass = 0; pass < 2; pass++) {
    const q = rng(d.seed + 5);
    for (let i = 0; i < 8; i++) {
      const spread = (i - 3.5) * mixn(0.62, 0.14, run);
      let a = Math.PI + spread, x = -3 + Math.cos(a) * 7, y = Math.sin(a) * 9;
      const long = (3.6 + q() * 1.1) * (1 + run * 0.15), twist = (q() - 0.5) * 2, beat = t * (0.5 + q() * 0.4) + i * 1.9;
      const pts = [x, y];
      const n = 13;
      for (let k = 1; k <= n; k++) {
        const u = k / n;
        a += (Math.sin(beat - k * 0.35) * 0.13 + twist * 0.42 * u * u) * (1 - run) + Math.sin(t * 9 - k * 0.6) * 0.05 * run;
        x += Math.cos(a) * long;
        y += Math.sin(a) * long;
        pts.push(x, y);
      }
      if (pass === 0) {
        c.strokeStyle = edge;
        limb(c, pts, 9.4, 2.2);
      } else {
        c.strokeStyle = body;
        limb(c, pts, 7.4, 1.1);
        // Suckers show along one side where the arm turns over.
        c.fillStyle = css(mix(base, WHITE, 0.65), 0.85);
        const s = twist > 0 ? 1 : -1;
        for (let k = 4; k < n; k++) {
          const dx = pts[k * 2 + 2] - pts[k * 2], dy = pts[k * 2 + 3] - pts[k * 2 + 1], l = Math.hypot(dx, dy) || 1;
          const w = (7.4 - 6.3 * (k / n)) * 0.34;
          ellipse(c, pts[k * 2] - (dy / l) * w * s, pts[k * 2 + 1] + (dx / l) * w * s, w * 0.42, w * 0.42);
          c.fill();
        }
      }
    }
  }
  // The mantle breathes.
  const breath = 1 + 0.045 * Math.sin(t * 1.7 + d.seed) + run * 0.06 * Math.sin(t * 11);
  const mx = 15 + run * 5, rx = 20 * (1 + run * 0.2), ry = 14.5 * breath * (1 - run * 0.18);
  c.beginPath();
  c.moveTo(-9, -9);
  c.bezierCurveTo(0, -11, 0, -ry, mx, -ry);
  c.bezierCurveTo(mx + rx, -ry, mx + rx, ry, mx, ry);
  c.bezierCurveTo(0, ry, 0, 11, -9, 9);
  c.closePath();
  const g = c.createRadialGradient(mx - 2, -6, 2, mx, 0, 25);
  g.addColorStop(0, glow);
  g.addColorStop(0.45, body);
  g.addColorStop(1, edge);
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = edge;
  c.lineWidth = 1;
  c.stroke();
  // Mottling.
  for (let i = 0; i < 16; i++) {
    const a = r() * TAU, k = Math.sqrt(r()) * 0.8;
    c.fillStyle = i % 3 ? css(mix(base, DARK, 0.35), 0.45) : css(mix(base, WHITE, 0.6), 0.5);
    ellipse(c, mx + Math.cos(a) * rx * 0.8 * k, Math.sin(a) * ry * k, 0.8 + r() * 1.5, 0.7 + r() * 1.1, a);
    c.fill();
  }
  // Eyes, with their sideways slits.
  for (const s of [1, -1]) {
    c.fillStyle = edge;
    ellipse(c, -4, s * 8.6, 4.6, 4);
    c.fill();
    c.fillStyle = "#ffe9a8";
    ellipse(c, -4, s * 9, 3.2, 2.7);
    c.fill();
    c.fillStyle = "#120c16";
    ellipse(c, -4, s * 9.1, 2.3, 0.9 + d.alarm * 0.7);
    c.fill();
  }
}
const mixn = (a: number, b: number, t: number) => a + (b - a) * t;

// ---- garden eels --------------------------------------------------------------
function paintEels(c: C, d: Dweller, t: number) {
  const r = rng(d.seed);
  const banded = d.hue > 0.55;
  const spots: [number, number, number, number, number][] = [];
  for (let i = 0; i < 7; i++) spots.push([((i % 4) - 1.5) * 24 + (i > 3 ? 12 : 0) + (r() - 0.5) * 12, (i > 3 ? 15 : -8) + (r() - 0.5) * 12, 30 + r() * 20, r() * TAU, r()]);
  spots.sort((a, b) => a[1] - b[1]);
  for (const [x, y, tall, ph, shy] of spots) {
    // Down fast, all together; up again one by one.
    const out = 1 - smooth(0.12 + shy * 0.12, 0.5 + shy * 0.3, d.alarm);
    c.fillStyle = "rgba(255,246,220,0.55)";
    ellipse(c, x, y + 0.8, 5.6, 2.9);
    c.fill();
    c.fillStyle = "rgba(60,42,24,0.75)";
    ellipse(c, x, y, 3.5, 1.7);
    c.fill();
    const h = tall * out;
    if (h < 2) continue;
    const pts: number[] = [];
    const n = 12;
    for (let k = 0; k <= n; k++) {
      const u = k / n;
      const s = Math.sin(t * 1.1 + ph - u * 2.4) * 5 * u + Math.sin(t * 0.43 + d.seed) * 6 * u * u;
      // The top leans over into the current, looking for food.
      pts.push(x + s + Math.max(0, u - 0.78) * 34, y - h * (u - Math.max(0, u - 0.82) * 0.75));
    }
    c.strokeStyle = banded ? "#8a3d12" : "#6b5a44";
    limb(c, pts, 5.6, 5.2);
    c.strokeStyle = banded ? "#ff9a2e" : "#f7ecd0";
    limb(c, pts, 4.2, 4);
    c.fillStyle = banded ? "#fff4dc" : "#4a3a2c";
    for (let k = 1; k < n - 1; k++) {
      if (banded ? k % 2 : false) continue;
      ellipse(c, pts[k * 2] + (banded ? 0 : (k % 2 ? 0.9 : -0.9)), pts[k * 2 + 1], banded ? 2 : 0.85, banded ? 0.9 : 0.85);
      c.fill();
    }
    const ex = pts[n * 2], ey = pts[n * 2 + 1];
    c.fillStyle = "#fff";
    ellipse(c, ex - 0.4, ey - 0.9, 1.5, 1.5);
    c.fill();
    c.fillStyle = "#100c14";
    ellipse(c, ex - 0.1, ey - 0.9, 1, 1);
    c.fill();
  }
}

// ---- giant clam ---------------------------------------------------------------
const CLAMS: [string, string, string][] = [
  ["#1466ff", "#17d4f0", "#5b2be0"],
  ["#7a2bf0", "#e05cff", "#2a3ce8"],
  ["#00a88f", "#7dffb8", "#0b62d8"],
];

/** The wavy edge of one valve: five deep folds, like the real thing. */
const fold = (u: number, depth: number) => Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.6 * (1 + depth * Math.cos(u * Math.PI * 10));

function clamShell(c: C) {
  for (const s of [1, -1]) {
    c.beginPath();
    c.moveTo(-48, 0);
    for (let i = 0; i <= 80; i++) c.lineTo(-48 + (96 * i) / 80, s * 30 * fold(i / 80, 0.13));
    c.closePath();
    const g = c.createLinearGradient(0, 0, 0, s * 32);
    g.addColorStop(0, "#b59c7a");
    g.addColorStop(0.75, "#f2e4c6");
    g.addColorStop(1, "#9c8260");
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = "#6d573c";
    c.lineWidth = 1.1;
    c.stroke();
    // Ribs running out to each fold, and growth lines across them.
    c.strokeStyle = "rgba(110,84,52,0.45)";
    for (let i = 1; i < 10; i++) {
      const u = i / 10;
      c.lineWidth = i % 2 ? 1.5 : 0.7;
      c.beginPath();
      c.moveTo(-30 + 60 * u, 0);
      c.lineTo(-48 + 96 * u, s * 29 * fold(u, 0.13));
      c.stroke();
    }
  }
}

function paintClam(c: C, d: Dweller, t: number, night: number) {
  const [deep, bright, rim] = choose(CLAMS, d.hue);
  const open = (0.8 + 0.2 * Math.sin(t * 0.55 + d.seed)) * (1 - smooth(0.05, 0.6, d.alarm));
  c.rotate(((d.a % 1) - 0.5) * 0.9);
  if (night > 0) {
    const g = c.createRadialGradient(0, 0, 8, 0, 0, 62);
    g.addColorStop(0, css(rgb(bright), 0.4 * night * (0.3 + 0.7 * open)));
    g.addColorStop(1, css(rgb(bright), 0));
    c.fillStyle = g;
    ellipse(c, 0, 0, 62, 62);
    c.fill();
  }
  stamp(c, picture("clam", 104, clamShell), 104);
  // The soft lips, spilling out over the shell when it's open.
  const inner = (u: number) => (1.2 + 5 * open) * Math.sin(Math.PI * u) ** 0.8;
  const outer = (u: number, s: number) => (3 + 19.5 * open) * fold(u, 0.2) + Math.sin(u * 26 + t * 1.3 + s) * 0.7 * open;
  c.fillStyle = "#150a26";
  c.beginPath();
  c.moveTo(-40, 0);
  for (let i = 0; i <= 30; i++) c.lineTo(-40 + (80 * i) / 30, -inner(i / 30) - 0.6);
  for (let i = 30; i >= 0; i--) c.lineTo(-40 + (80 * i) / 30, inner(i / 30) + 0.6);
  c.closePath();
  c.fill();
  for (const s of [1, -1]) {
    c.beginPath();
    for (let i = 0; i <= 48; i++) {
      const u = i / 48;
      c.lineTo(-42 + 84 * u, s * (inner(u) + 0.4));
    }
    for (let i = 48; i >= 0; i--) {
      const u = i / 48;
      c.lineTo(-42 + 84 * u, s * Math.max(outer(u, s), inner(u) + 0.6));
    }
    c.closePath();
    const g = c.createLinearGradient(0, 0, 0, s * 24);
    g.addColorStop(0, deep);
    g.addColorStop(0.42, deep);
    g.addColorStop(0.8, bright);
    g.addColorStop(1, rim);
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = rim;
    c.lineWidth = 1.3;
    c.stroke();
    // Light-catching spots along the lips.
    if (open > 0.15) {
      for (let i = 1; i < 18; i++) {
        const u = i / 18, a = inner(u), b = outer(u, s);
        const shine = 0.55 + 0.45 * Math.sin(t * 1.6 + i * 1.7 + d.seed);
        c.fillStyle = `rgba(225,255,255,${0.75 * shine * open})`;
        ellipse(c, -42 + 84 * u, s * mixn(a, b, i % 2 ? 0.72 : 0.42), i % 2 ? 1.4 : 1, i % 2 ? 1.1 : 0.9);
        c.fill();
      }
    }
  }
}

// ---- starfish -----------------------------------------------------------------
const STARS = ["#ff7a1a", "#f0337e", "#2f62ff", "#ffb01f"];

function star(c: C, col: string) {
  const path = (k: number) => {
    c.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - Math.PI / 2, h = TAU / 10;
      const at = (r: number, b: number): [number, number] => [Math.cos(b) * r * k, Math.sin(b) * r * k];
      const [vx, vy] = at(15, a - h);
      if (!i) c.moveTo(vx, vy);
      const [lx, ly] = at(45, a - 0.1), [tx, ty] = at(50, a), [rx, ry] = at(45, a + 0.1), [nx, ny] = at(15, a + h);
      c.quadraticCurveTo(...at(27, a - 0.36), lx, ly);
      c.quadraticCurveTo(tx, ty, rx, ry);
      c.quadraticCurveTo(...at(27, a + 0.36), nx, ny);
    }
    c.closePath();
  };
  path(1);
  const g = c.createRadialGradient(-6, -8, 3, 0, 0, 50);
  g.addColorStop(0, lighter(col, 0.4));
  g.addColorStop(0.45, col);
  g.addColorStop(1, darker(col, 0.3));
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = darker(col, 0.45);
  c.lineWidth = 1.4;
  c.stroke();
  // Rows of pale bumps down each arm.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU - Math.PI / 2;
    for (let k = 0; k < 8; k++) {
      const r = 5 + k * 5, w = 1.9 - k * 0.13;
      c.fillStyle = lighter(col, 0.7);
      ellipse(c, Math.cos(a) * r, Math.sin(a) * r, w, w);
      c.fill();
      if (k > 0 && k < 6)
        for (const s of [1, -1]) {
          const b = a + (s * (6.6 - k * 0.85)) / r;
          c.fillStyle = lighter(col, 0.45);
          ellipse(c, Math.cos(b) * r, Math.sin(b) * r, 1, 1);
          c.fill();
        }
    }
  }
}

// ---- everyone -----------------------------------------------------------------
/** How far each one's shadow spreads: half-width and half-height, units. */
const SHADE: Record<Dweller["kind"], [number, number] | null> = {
  crab: [38, 24], seahorse: [16, 6], octopus: [42, 36], eels: null, clam: [50, 32], starfish: [34, 34],
};

/** Draw whoever is in view. `top` is the floor y at the top of the screen. */
export function paintFloor(c: C, f: Floor, top: number, H: number, night: number, t: number) {
  c.save();
  c.lineCap = c.lineJoin = "round";
  for (const d of f.dwellers) {
    const y = d.y - top;
    if (y < -d.size * 1.3 || y > H + d.size * 1.3) continue;
    c.save();
    c.translate(d.x, y);
    c.scale(d.size / 100, d.size / 100);
    const sh = SHADE[d.kind];
    if (sh) {
      c.fillStyle = `rgba(0,20,30,${0.24 * (1 - night * 0.6)})`;
      ellipse(c, 6, 9, sh[0], sh[1]);
      c.fill();
    }
    if (d.kind === "crab") paintCrab(c, d);
    else if (d.kind === "seahorse") paintSeahorse(c, d, t);
    else if (d.kind === "octopus") paintOctopus(c, d, t);
    else if (d.kind === "eels") paintEels(c, d, t);
    else if (d.kind === "clam") paintClam(c, d, t, night);
    else {
      const col = choose(STARS, d.hue);
      c.rotate(d.a);
      stamp(c, picture(`star${col}`, 110, (k) => star(k, col)), 110);
    }
    c.restore();
  }
  // Ink: a cloud that swells and thins.
  for (const p of f.puffs) {
    const u = p.age / INK, r = p.size * (0.25 + 0.75 * Math.sqrt(u));
    const q = rng(Math.floor(p.size * 1000));
    for (let i = 0; i < 6; i++) {
      const a = q() * TAU, k = q() * r * 0.45;
      const x = p.x + Math.cos(a) * k, y = p.y - top + Math.sin(a) * k;
      const g = c.createRadialGradient(x, y, 0, x, y, r * 0.75);
      g.addColorStop(0, `rgba(34,16,48,${0.5 * (1 - u)})`);
      g.addColorStop(1, "rgba(34,16,48,0)");
      c.fillStyle = g;
      ellipse(c, x, y, r * 0.75, r * 0.75);
      c.fill();
    }
  }
  c.restore();
}
