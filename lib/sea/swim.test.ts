import { describe, expect, it } from "vitest";
import { avoidance, cast, scrollBy, step, type Rect } from "./swim";

const W = 1440;
const H = 900;

function run(seconds: number, avoid: Rect[] = [], onStep?: (t: number) => void) {
  const fish = cast(W, H, 11);
  for (let i = 0; i < seconds * 60; i++) {
    step(fish, { W, H, t: i / 60, avoid, stir: null }, 1 / 60);
    onStep?.(i / 60);
  }
  return fish;
}

describe("the reef's animals", () => {
  it("cast a smaller school on phones", () => {
    expect(cast(390, 844).length).toBeLessThan(cast(W, H).length);
  });

  it("stay around the screen for a minute", () => {
    const fish = run(60);
    for (const f of fish) {
      expect(f.x).toBeGreaterThan(-W * 0.6);
      expect(f.x).toBeLessThan(W * 1.6);
      expect(f.y).toBeGreaterThan(-H * 0.7);
      expect(f.y).toBeLessThan(H * 1.7);
    }
  });

  it("keep schoolmates from overlapping", () => {
    const fish = run(30).filter((f) => f.kind === "tang");
    let close = 0, pairs = 0;
    for (let i = 0; i < fish.length; i++)
      for (let j = i + 1; j < fish.length; j++) {
        pairs++;
        if (Math.hypot(fish[i].x - fish[j].x, fish[i].y - fish[j].y) < fish[i].len * 0.4) close++;
      }
    expect(close / pairs).toBeLessThan(0.05);
  });

  it("swim around a block of text, not through it", () => {
    const text: Rect = { x: 120, y: 160, w: 520, h: 520 };
    let inside = 0, samples = 0;
    const fish = cast(W, H, 11);
    for (let i = 0; i < 60 * 60; i++) {
      step(fish, { W, H, t: i / 60, avoid: [text], stir: null }, 1 / 60);
      if (i < 600) continue; // let them find their way out first
      for (const f of fish) {
        samples++;
        if (f.x > text.x && f.x < text.x + text.w && f.y > text.y && f.y < text.y + text.h) inside++;
      }
    }
    expect(inside / samples).toBeLessThan(0.05);
  });

  it("push out of a box toward its nearest edge", () => {
    const [fx, fy] = avoidance(105, 150, [{ x: 100, y: 100, w: 300, h: 300 }], 10);
    expect(fx).toBeLessThan(0);
    expect(fy).toBe(0);
    expect(avoidance(10, 10, [{ x: 100, y: 100, w: 300, h: 300 }], 10)).toEqual([0, 0]);
  });

  it("drift with the scroll, nearer ones faster", () => {
    const fish = cast(W, H, 3);
    const before = fish.map((f) => f.y);
    scrollBy(fish, 100);
    fish.forEach((f, i) => expect(before[i] - f.y).toBeGreaterThan(40));
  });
});
