/**
 * The seabed: sand, rocks, seagrass and corals, laid out once from a seed
 * (pure, tested) and painted once onto a tall canvas that the water shader
 * scrolls under the surface.
 */
import { rng } from "./swim";

export type CoralKind = "brain" | "staghorn" | "table" | "fan" | "anemone" | "sponge" | "rock" | "grass";
export type Coral = { kind: CoralKind; x: number; y: number; r: number; hue: number; seed: number };

const TAU = Math.PI * 2;
const smooth = (x: number) => {
  const t = x < 0 ? 0 : x > 1 ? 1 : x;
  return t * t * (3 - 2 * t);
};

/**
 * How much reef belongs at a point across the page: thick along both edges,
 * thin down the middle, where the text columns run.
 */
export function density(xNorm: number) {
  const edge = smooth(Math.abs(xNorm - 0.5) * 2 - 0.2);
  return 0.12 + 0.88 * edge;
}

export function layout(W: number, H: number, seed = 21): Coral[] {
  const r = rng(seed);
  const out: Coral[] = [];
  const cell = Math.max(90, Math.min(W, 1440) / 11);
  const kinds: CoralKind[] = ["brain", "staghorn", "table", "fan", "anemone", "sponge", "rock", "grass", "grass", "rock"];
  for (let y = -cell / 2; y < H + cell; y += cell)
    for (let x = -cell / 2; x < W + cell; x += cell) {
      const px = x + r() * cell;
      const py = y + r() * cell;
      if (r() > density(px / W)) continue;
      const kind = kinds[Math.floor(r() * kinds.length)];
      const big = kind === "table" || kind === "brain" ? 1.25 : kind === "grass" ? 0.9 : 1;
      out.push({ kind, x: px, y: py, r: cell * (0.28 + r() * 0.3) * big, hue: r(), seed: r() * 1e6 });
    }
  // Big pieces first so smaller ones sit on top.
  return out.sort((a, b) => b.r - a.r);
}

type C = CanvasRenderingContext2D;

function blob(c: C, x: number, y: number, rad: number, wob: number, r: () => number) {
  const n = 14;
  const k: number[] = [];
  for (let i = 0; i < n; i++) k.push(1 + (r() - 0.5) * wob);
  c.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const rr = rad * k[i % n];
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i === 0) c.moveTo(px, py);
    else {
      const pa = ((i - 0.5) / n) * TAU;
      const pr = rad * (k[(i - 1) % n] + k[i % n]) * 0.5 * 1.04;
      c.quadraticCurveTo(x + Math.cos(pa) * pr, y + Math.sin(pa) * pr, px, py);
    }
  }
  c.closePath();
}

const PAL = {
  brain: ["#c9a45c", "#b98d4e", "#9fb06a"],
  staghorn: ["#d7a98a", "#b58ac9", "#e3c27a"],
  table: ["#6fa596", "#8a9f6a", "#7a8fb0"],
  fan: ["#a0508a", "#c0567a", "#8a5ab0"],
  anemone: ["#7fcf9a", "#e58ab8", "#b7e07a"],
  sponge: ["#e08a3a", "#e6c24a", "#d0603e"],
};
const pick = (list: string[], h: number) => list[Math.floor(h * list.length) % list.length];

function paintCoral(c: C, k: Coral) {
  const r = rng(Math.floor(k.seed));
  const { x, y } = k;
  const R = k.r;
  c.save();
  // A soft contact shadow under everything.
  const sh = c.createRadialGradient(x + R * 0.12, y + R * 0.18, R * 0.2, x + R * 0.12, y + R * 0.18, R * 1.15);
  sh.addColorStop(0, "rgba(40,30,15,0.28)");
  sh.addColorStop(1, "rgba(40,30,15,0)");
  c.fillStyle = sh;
  c.beginPath();
  c.arc(x + R * 0.12, y + R * 0.18, R * 1.15, 0, TAU);
  c.fill();

  switch (k.kind) {
    case "rock": {
      const g = c.createRadialGradient(x - R * 0.3, y - R * 0.3, R * 0.1, x, y, R);
      g.addColorStop(0, "#9a917f");
      g.addColorStop(1, "#5d5546");
      c.fillStyle = g;
      blob(c, x, y, R * 0.7, 0.5, r);
      c.fill();
      c.fillStyle = "rgba(110,140,80,0.35)";
      for (let i = 0; i < 6; i++) {
        c.beginPath();
        c.arc(x + (r() - 0.5) * R, y + (r() - 0.5) * R * 0.8, R * (0.06 + r() * 0.08), 0, TAU);
        c.fill();
      }
      break;
    }
    case "brain": {
      const base = pick(PAL.brain, k.hue);
      const g = c.createRadialGradient(x - R * 0.25, y - R * 0.25, R * 0.1, x, y, R * 0.8);
      g.addColorStop(0, "#efe0b0");
      g.addColorStop(1, base);
      c.fillStyle = g;
      blob(c, x, y, R * 0.75, 0.25, r);
      c.fill();
      // Meandering grooves.
      c.save();
      blob(c, x, y, R * 0.75, 0.25, rng(Math.floor(k.seed)));
      c.clip();
      c.strokeStyle = "rgba(90,60,25,0.45)";
      c.lineWidth = Math.max(1, R * 0.035);
      for (let ring = 0.15; ring < 0.8; ring += 0.11) {
        c.beginPath();
        for (let i = 0; i <= 48; i++) {
          const a = (i / 48) * TAU;
          const wig = Math.sin(a * 7 + ring * 20 + k.seed) * R * 0.04;
          const rr = R * ring + wig;
          if (i) c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
          else c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        c.stroke();
      }
      c.restore();
      break;
    }
    case "staghorn": {
      const col = pick(PAL.staghorn, k.hue);
      c.lineCap = "round";
      const branch = (bx: number, by: number, a: number, len: number, w: number, depth: number) => {
        const ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len;
        c.strokeStyle = col;
        c.lineWidth = w;
        c.beginPath();
        c.moveTo(bx, by);
        c.lineTo(ex, ey);
        c.stroke();
        if (depth <= 0) {
          c.fillStyle = "rgba(255,245,225,0.9)";
          c.beginPath();
          c.arc(ex, ey, w * 0.55, 0, TAU);
          c.fill();
          return;
        }
        branch(ex, ey, a + 0.45 + (r() - 0.5) * 0.3, len * 0.72, w * 0.78, depth - 1);
        branch(ex, ey, a - 0.45 + (r() - 0.5) * 0.3, len * 0.72, w * 0.78, depth - 1);
      };
      const arms = 5 + Math.floor(r() * 3);
      for (let i = 0; i < arms; i++) branch(x, y, (i / arms) * TAU + r() * 0.4, R * 0.36, R * 0.11, 2);
      break;
    }
    case "table": {
      const col = pick(PAL.table, k.hue);
      const g = c.createRadialGradient(x, y, R * 0.05, x, y, R * 0.95);
      g.addColorStop(0, "#c9e2d6");
      g.addColorStop(0.6, col);
      g.addColorStop(1, "rgba(60,90,80,0.9)");
      c.fillStyle = g;
      blob(c, x, y, R * 0.9, 0.18, r);
      c.fill();
      c.strokeStyle = "rgba(240,255,245,0.35)";
      c.lineWidth = Math.max(0.8, R * 0.015);
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * TAU;
        c.beginPath();
        c.moveTo(x + Math.cos(a) * R * 0.1, y + Math.sin(a) * R * 0.1);
        c.lineTo(x + Math.cos(a) * R * 0.85, y + Math.sin(a) * R * 0.85);
        c.stroke();
      }
      break;
    }
    case "fan": {
      const col = pick(PAL.fan, k.hue);
      const a0 = r() * TAU;
      c.strokeStyle = col;
      c.lineCap = "round";
      const net = (bx: number, by: number, a: number, len: number, w: number, d: number) => {
        const ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len;
        c.lineWidth = w;
        c.beginPath();
        c.moveTo(bx, by);
        c.lineTo(ex, ey);
        c.stroke();
        if (d > 0) {
          net(ex, ey, a + 0.32, len * 0.8, w * 0.75, d - 1);
          net(ex, ey, a - 0.32, len * 0.8, w * 0.75, d - 1);
        }
      };
      net(x, y, a0, R * 0.25, R * 0.06, 4);
      break;
    }
    case "anemone": {
      const col = pick(PAL.anemone, k.hue);
      c.lineCap = "round";
      c.strokeStyle = col;
      c.lineWidth = Math.max(1.5, R * 0.07);
      for (let i = 0; i < 60; i++) {
        const a = r() * TAU;
        const l = R * (0.35 + r() * 0.5);
        const curl = (r() - 0.5) * 0.6;
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + Math.cos(a + curl) * l * 0.6, y + Math.sin(a + curl) * l * 0.6, x + Math.cos(a) * l, y + Math.sin(a) * l);
        c.stroke();
      }
      c.fillStyle = "rgba(255,240,250,0.8)";
      for (let i = 0; i < 26; i++) {
        const a = r() * TAU;
        const l = R * (0.5 + r() * 0.35);
        c.beginPath();
        c.arc(x + Math.cos(a) * l, y + Math.sin(a) * l, R * 0.05, 0, TAU);
        c.fill();
      }
      break;
    }
    case "sponge": {
      const col = pick(PAL.sponge, k.hue);
      for (let i = 0; i < 5; i++) {
        const px = x + (r() - 0.5) * R * 0.9, py = y + (r() - 0.5) * R * 0.9;
        const rr = R * (0.16 + r() * 0.14);
        c.fillStyle = col;
        c.beginPath();
        c.arc(px, py, rr, 0, TAU);
        c.fill();
        c.fillStyle = "rgba(60,25,10,0.65)";
        c.beginPath();
        c.arc(px, py, rr * 0.5, 0, TAU);
        c.fill();
      }
      break;
    }
    case "grass": {
      c.lineCap = "round";
      for (let i = 0; i < 26; i++) {
        const bx = x + (r() - 0.5) * R * 1.2, by = y + (r() - 0.5) * R * 1.2;
        const a = -Math.PI / 2 + (r() - 0.5) * 1.2;
        const l = R * (0.3 + r() * 0.5);
        c.strokeStyle = r() > 0.5 ? "rgba(70,120,60,0.8)" : "rgba(100,150,70,0.75)";
        c.lineWidth = Math.max(1.2, R * 0.04);
        c.beginPath();
        c.moveTo(bx, by);
        c.quadraticCurveTo(bx + Math.cos(a + 0.6) * l * 0.5, by + Math.sin(a + 0.6) * l * 0.5, bx + Math.cos(a) * l, by + Math.sin(a) * l);
        c.stroke();
      }
      break;
    }
  }
  c.restore();
}

/** Paint the seabed for a floor of W x H css px at `scale` device px per css px. */
export function paintSeabed(W: number, H: number, scale: number, seed = 21) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(W * scale));
  canvas.height = Math.max(1, Math.round(H * scale));
  const c = canvas.getContext("2d")!;
  c.scale(scale, scale);
  const r = rng(seed + 1);

  // Sand, with a gentle warm-cool variation.
  c.fillStyle = "#f1e9d2";
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < (W * H) / 60000; i++) {
    const x = r() * W, y = r() * H, rad = 80 + r() * 260;
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    const warm = r() > 0.5;
    g.addColorStop(0, warm ? "rgba(214,190,140,0.5)" : "rgba(240,236,214,0.55)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // Ripples in the sand.
  c.lineCap = "round";
  for (let i = 0; i < (W * H) / 9000; i++) {
    const x = r() * W, y = r() * H, l = 30 + r() * 70, a = 0.25 + (r() - 0.5) * 0.4;
    c.strokeStyle = r() > 0.5 ? "rgba(170,140,90,0.22)" : "rgba(255,250,235,0.35)";
    c.lineWidth = 1 + r() * 1.5;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 + 5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    c.stroke();
  }
  // Grain.
  for (let i = 0; i < (W * H) / 260; i++) {
    c.fillStyle = r() > 0.5 ? "rgba(120,95,55,0.18)" : "rgba(255,255,255,0.22)";
    c.fillRect(r() * W, r() * H, 1, 1);
  }
  for (const k of layout(W, H, seed)) paintCoral(c, k);
  return canvas;
}
