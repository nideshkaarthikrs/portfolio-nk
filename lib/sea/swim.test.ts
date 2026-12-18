import { describe, expect, it } from "vitest";
import { avoidance, cast, scrollBy, step, type Kind, type Rect } from "./swim";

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

  it("leave room between the big ones of different kinds", () => {
    const fish = cast(W, H, 11);
    const big = fish.filter((f) => f.len > 60 && f.kind !== "tang");
    let over = 0, n = 0;
    for (let i = 0; i < 60 * 90; i++) {
      step(fish, { W, H, t: i / 60, avoid: [], stir: null }, 1 / 60);
      if (i < 600) continue;
      for (let a = 0; a < big.length; a++)
        for (let b = a + 1; b < big.length; b++) {
          if (big[a].group && big[a].group === big[b].group) continue;
          n++;
          if (Math.hypot(big[a].x - big[b].x, big[a].y - big[b].y) < (big[a].len + big[b].len) * 0.3) over++;
        }
    }
    expect(over / n).toBeLessThan(0.004);
  });

  it("drift with the scroll, nearer ones faster", () => {
    const fish = cast(W, H, 3);
    const before = fish.map((f) => f.y);
    scrollBy(fish, 100);
    fish.forEach((f, i) => expect(before[i] - f.y).toBeGreaterThan(40));
  });

  const count = (w: number, h: number, kind: Kind) => cast(w, h).filter((f) => f.kind === kind).length;

  it("has room for everyone, fewer on phones", () => {
    const kinds: [Kind, number, number][] = [["anthias", 22, 10], ["parrot", 3, 2], ["angel", 2, 2], ["butterfly", 2, 0], ["lion", 1, 1], ["puffer", 1, 1], ["jelly", 9, 5]];
    for (const [kind, desk, phone] of kinds) {
      expect(count(W, H, kind)).toBe(desk);
      expect(count(390, 844, kind)).toBe(phone);
    }
  });

  it("keeps the first animals where they always were", () => {
    const fish = cast(W, H, 11);
    expect(fish.slice(0, 30).map((f) => f.kind)).toEqual([...Array(12).fill("tang"), ...Array(10).fill("yellowtang"), "clown", "clown", "turtle", "ray", "shark", "jelly", "jelly", "jelly"]);
    expect([fish[0].x, fish[0].y, fish[26].x, fish[26].y].map(Math.round)).toEqual([751, 526, 960, 688]);
  });

  it("puffs up instead of fleeing, then lets it go", () => {
    const fish = cast(W, H, 11);
    const p = fish.find((f) => f.kind === "puffer")!;
    for (let i = 0; i < 120; i++) step(fish, { W, H, t: i / 60, avoid: [], stir: null }, 1 / 60);
    [p.x, p.y] = [W / 2, H / 2];
    let most = 0, fastest = 0;
    for (let i = 0; i < 360; i++) {
      step(fish, { W, H, t: 2 + i / 60, avoid: [], stir: i < 6 ? { x: p.x + 50, y: p.y, age: 0 } : null }, 1 / 60);
      most = Math.max(most, p.mood);
      fastest = Math.max(fastest, p.v);
    }
    expect(most).toBeGreaterThan(0.9);
    expect(p.mood).toBeLessThan(0.1);
    expect(fastest).toBeLessThan(p.len);
  });

  it("settles even if the pointer never leaves", () => {
    const fish = cast(W, H, 11);
    const f = fish.find((x) => x.kind === "lion")!;
    let calm = 0, was = true;
    for (let i = 0; i < 60 * 30; i++) {
      step(fish, { W, H, t: i / 60, avoid: [], stir: { x: f.x + 20, y: f.y, age: 0 } }, 1 / 60);
      const now = f.mood < 0.1;
      if (now && !was) calm++;
      was = now;
    }
    expect(calm).toBeGreaterThanOrEqual(2);
  });

  it("scatter the bright school and let it gather again", () => {
    const fish = cast(W, H, 11);
    const school = fish.filter((f) => f.kind === "anthias");
    let near = 0, n = 0;
    for (let i = 0; i < 60 * 60; i++) {
      step(fish, { W, H, t: i / 60, avoid: [], stir: null }, 1 / 60);
      if (i < 600) continue;
      const cx = school.reduce((s, f) => s + f.x, 0) / school.length, cy = school.reduce((s, f) => s + f.y, 0) / school.length;
      for (const f of school) {
        n++;
        if (Math.hypot(f.x - cx, f.y - cy) < f.len * 12) near++;
      }
    }
    expect(near / n).toBeGreaterThan(0.9);
    const one = school[0];
    step(fish, { W, H, t: 60, avoid: [], stir: { x: one.x + 10, y: one.y, age: 0 } }, 1 / 60);
    expect(one.fear).toBeGreaterThan(0);
  });

  it("the big ones don't care", () => {
    const fish = cast(W, H, 11);
    for (const f of fish.filter((x) => ["turtle", "ray", "shark"].includes(x.kind))) {
      step(fish, { W, H, t: 0, avoid: [], stir: { x: f.x, y: f.y, age: 0 } }, 1 / 60);
      expect(f.fear).toBe(0);
    }
  });

  it("come in from the other side on a long scroll, schools together", () => {
    const inView = (fish: ReturnType<typeof cast>) => fish.filter((f) => f.y > 0 && f.y < H).length;
    for (const way of [1, -1]) {
      const fish = run(5);
      const before = fish.map((f) => [f.x, f.y]);
      let least = Infinity;
      for (let i = 0; i < 100; i++) {
        scrollBy(fish, way * 60, H);
        least = Math.min(least, inView(fish));
        fish.forEach((f, j) => {
          // Nobody appears or vanishes in plain sight.
          const jump = Math.abs(f.y - before[j][1]) > 200;
          if (jump) for (const y of [f.y, before[j][1]]) expect(y < -f.len || y > H + f.len).toBe(true);
          before[j] = [f.x, f.y];
        });
      }
      expect(least).toBeGreaterThan(8);
      const school = fish.filter((f) => f.kind === "anthias"), mid = school.reduce((s, f) => s + f.y, 0) / school.length;
      for (const f of school) expect(Math.abs(f.y - mid)).toBeLessThan(H * 0.8);
    }
  });
});

describe("the CSN school", () => {
  // The drawing's middle, and where its four creators stand.
  const corners = (w: number, h: number) => ({ 1: [w * 0.55, h * 0.3], 2: [w * 0.9, h * 0.3], 4: [w * 0.55, h * 0.7], 5: [w * 0.9, h * 0.7] }) as Record<number, [number, number]>;
  const run = (w: number, h: number, seconds: number, gathered = true, seed = 11) => {
    const fish = cast(w, h, seed);
    const c = { x: w * 0.72, y: h / 2 };
    const world = { W: w, H: h, t: 0, avoid: [], stir: null, gather: gathered ? { ...c, r: 70, from: corners(w, h), age: 0 } : null };
    for (let i = 0; i < seconds * 60; i++) {
      world.t = i / 60;
      if (world.gather) world.gather.age = i / 60;
      step(fish, world, 1 / 60);
    }
    return { fish, c };
  };
  const inSchool = (f: { group: number }) => [1, 2, 4, 5].includes(f.group);

  it("brings all four schools together within five seconds", () => {
    for (const [w, h] of [[W, H], [390, 844]]) {
      const { fish, c } = run(w, h, 5);
      const near = fish.filter(inSchool).filter((f) => Math.hypot(f.x - c.x, f.y - c.y) < 70 * 2.6);
      expect(near.length / fish.filter(inSchool).length, `${w}px`).toBeGreaterThan(0.85);
    }
  });
  it("keeps them circling, all the same way round", () => {
    const fish = cast(W, H, 11);
    const c = { x: W * 0.72, y: H / 2 };
    const world = { W, H, t: 0, avoid: [], stir: null, gather: { ...c, r: 70, from: corners(W, H), age: 0 } };
    const angle = () => fish.filter(inSchool).map((f) => Math.atan2(f.y - c.y, f.x - c.x));
    let turned = 0, samples = 0, before = angle();
    for (let i = 0; i < 60 * 14; i++) {
      world.t = world.gather.age = i / 60;
      step(fish, world, 1 / 60);
      if (i < 60 * 6 || i % 30) continue;
      const now = angle();
      now.forEach((a, k) => {
        samples++;
        if (Math.atan2(Math.sin(a - before[k]), Math.cos(a - before[k])) > 0) turned++;
      });
      before = now;
    }
    expect(turned / samples).toBeGreaterThan(0.8);
  });
  it("doesn't let them pile on top of one another", () => {
    const fish = run(W, H, 12).fish.filter(inSchool);
    let close = 0, pairs = 0;
    for (let i = 0; i < fish.length; i++)
      for (let j = i + 1; j < fish.length; j++) {
        pairs++;
        if (Math.hypot(fish[i].x - fish[j].x, fish[i].y - fish[j].y) < Math.min(fish[i].len, fish[j].len) * 0.4) close++;
      }
    expect(close / pairs).toBeLessThan(0.05);
  });
  it("leaves everyone else alone", () => {
    const pos = (gathered: boolean) => run(W, H, 6, gathered).fish.filter((f) => f.kind === "clown").map((f) => [f.x, f.y]);
    expect(pos(true)).toEqual(pos(false));
  });
});
