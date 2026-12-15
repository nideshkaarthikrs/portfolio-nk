/**
 * The cloud an octopus leaves behind, painted in Canvas2D: the one thing in
 * the sea too soft to need a body. Drawn small, since it is all blur.
 */
import { INK, type Puff } from "./floor-life";
import { rng, TAU } from "./swim";

/** It swells and thins. `top` is the floor y at the top of the screen. */
export function paintInk(c: CanvasRenderingContext2D, puffs: Puff[], top: number) {
  for (const p of puffs) {
    const u = p.age / INK, r = p.size * (0.25 + 0.75 * Math.sqrt(u));
    const q = rng(Math.floor(p.size * 1000));
    for (let i = 0; i < 6; i++) {
      const a = q() * TAU, k = q() * r * 0.45;
      const x = p.x + Math.cos(a) * k, y = p.y - top + Math.sin(a) * k;
      const g = c.createRadialGradient(x, y, 0, x, y, r * 0.75);
      g.addColorStop(0, `rgba(34,16,48,${0.5 * (1 - u)})`);
      g.addColorStop(1, "rgba(34,16,48,0)");
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r * 0.75, 0, TAU);
      c.fill();
    }
  }
}
