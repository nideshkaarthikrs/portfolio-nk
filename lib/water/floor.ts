/**
 * What lies on the floor: the build behind the pitch. Drawn once on a 2D
 * canvas as an alpha mask (the shader picks the colour for the time of day).
 *
 * The hero floor is AgentNegotiate's real architecture, from its case study:
 * a request parsed by the LLM, two agents trading offers through a
 * deterministic policy engine with hard limits, a deal, a payment link, and
 * every event chained into a SHA-256 audit log.
 */

type Box = { x: number; y: number; w: number; h: number; label: string; note?: string };

const MONO = "var(--font-geist-mono), ui-monospace, monospace";

export function drawHeroFloor(cssW: number, cssH: number, fontFamily?: string) {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(cssW * scale);
  canvas.height = Math.round(cssH * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.strokeStyle = "#fff";
  ctx.fillStyle = "#fff";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const wide = cssW >= 900;
  // The drawing sits beside the headline on desktop and under it on phones.
  const area = wide
    ? { x: cssW * 0.53, y: cssH * 0.17, w: cssW * 0.4, h: cssH * 0.7 }
    : { x: cssW * 0.08, y: cssH * 0.6, w: cssW * 0.84, h: cssH * 0.34 };
  const u = Math.min(area.w / 10, area.h / 8.4);
  const fs = Math.max(9, Math.round(u * 0.3));
  const font = fontFamily ?? MONO;
  const at = (gx: number, gy: number) => [area.x + gx * u, area.y + gy * u] as const;

  const box = (b: Box) => {
    const [x, y] = at(b.x, b.y);
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x, y, b.w * u, b.h * u);
    ctx.font = `500 ${fs}px ${font}`;
    ctx.textBaseline = "middle";
    ctx.fillText(b.label, x + u * 0.22, y + (b.note ? b.h * u * 0.36 : (b.h * u) / 2));
    if (b.note) {
      ctx.globalAlpha = 0.7;
      ctx.font = `400 ${Math.round(fs * 0.88)}px ${font}`;
      ctx.fillText(b.note, x + u * 0.22, y + b.h * u * 0.7);
      ctx.globalAlpha = 1;
    }
  };
  const arrow = (x0: number, y0: number, x1: number, y1: number, label?: string) => {
    const [ax, ay] = at(x0, y0);
    const [bx, by] = at(x1, y1);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    const a = Math.atan2(by - ay, bx - ax);
    const k = u * 0.16;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - k * Math.cos(a - 0.45), by - k * Math.sin(a - 0.45));
    ctx.lineTo(bx - k * Math.cos(a + 0.45), by - k * Math.sin(a + 0.45));
    ctx.closePath();
    ctx.fill();
    if (label) {
      ctx.font = `400 ${Math.round(fs * 0.85)}px ${font}`;
      ctx.globalAlpha = 0.75;
      ctx.textBaseline = "bottom";
      ctx.fillText(label, (ax + bx) / 2 + u * 0.1, (ay + by) / 2 - u * 0.06);
      ctx.globalAlpha = 1;
    }
  };

  // Title block, like the corner of a drawing sheet.
  ctx.font = `500 ${Math.round(fs * 1.05)}px ${font}`;
  ctx.textBaseline = "alphabetic";
  const [tx, ty] = at(0, -0.25);
  ctx.fillText("agentnegotiate / system", tx, ty);

  box({ x: 0, y: 0.4, w: 4.2, h: 1.1, label: "procurement request", note: "plain english" });
  box({ x: 5.6, y: 0.4, w: 4.4, h: 1.1, label: "llm parser", note: "gemini · groq" });
  arrow(4.2, 0.95, 5.6, 0.95);

  box({ x: 0, y: 2.9, w: 3.2, h: 1.1, label: "buyer agent", note: "target, budget" });
  box({ x: 6.8, y: 2.9, w: 3.2, h: 1.1, label: "seller agent", note: "list, floor" });
  box({ x: 3.6, y: 2.75, w: 2.8, h: 1.4, label: "policy engine", note: "deterministic" });
  arrow(7.8, 1.5, 7.8, 2.9);
  arrow(6.4, 1.5, 2.4, 2.9, "parsed terms");
  arrow(3.2, 3.25, 3.6, 3.25, "offer");
  arrow(6.4, 3.65, 6.8, 3.65);
  arrow(6.8, 3.25, 6.4, 3.25);
  arrow(3.6, 3.65, 3.2, 3.65);

  ctx.globalAlpha = 0.75;
  ctx.font = `400 ${Math.round(fs * 0.85)}px ${font}`;
  ctx.textBaseline = "top";
  const [lx, ly] = at(0, 4.2);
  ctx.fillText("hard limit: total ≤ budget", lx, ly);
  const [rx, ry] = at(6.8, 4.2);
  ctx.fillText("hard limit: price ≥ floor", rx, ry);
  ctx.globalAlpha = 1;

  box({ x: 3.6, y: 5.6, w: 2.8, h: 1.0, label: "deal", note: "rounds converge" });
  arrow(5, 4.15 + 0.85, 5, 5.6);
  box({ x: 7.2, y: 5.6, w: 2.8, h: 1.0, label: "payment link", note: "razorpay, test" });
  arrow(6.4, 6.1, 7.2, 6.1);

  // The audit chain: each event carries the hash of the one before.
  const [cx, cy] = at(0, 7.3);
  ctx.font = `400 ${Math.round(fs * 0.85)}px ${font}`;
  ctx.textBaseline = "bottom";
  ctx.globalAlpha = 0.75;
  ctx.fillText("audit trail · sha-256 chain", cx, cy - u * 0.08);
  ctx.globalAlpha = 1;
  for (let i = 0; i < 5; i++) {
    box({ x: i * 2.05, y: 7.3, w: 1.6, h: 0.75, label: `event ${i + 1}` });
    if (i < 4) arrow(i * 2.05 + 1.6, 7.67, (i + 1) * 2.05, 7.67);
  }

  return { canvas, size: [cssW, cssH] as [number, number] };
}
