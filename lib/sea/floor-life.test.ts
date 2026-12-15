import { describe, expect, it } from "vitest";
import { createFloor, growFloor, stepFloor, type Dweller, type DwellerKind, type Floor, type FloorWorld } from "./floor-life";

const W = 1440, H = 900, DT = 1 / 60;
const floor = (h = 4000, w = W, vh = H) => createFloor(w, h, vh);
const of = (f: Floor, kind: DwellerKind) => f.dwellers.filter((d) => d.kind === kind);
const where = (d: Dweller) => [d.kind, d.x, d.y];

/** Step with the view centred on a point, optionally stirring somewhere. */
function run(f: Floor, seconds: number, at: { x: number; y: number }, stir?: () => { x: number; y: number } | null, each?: () => void) {
  const w: FloorWorld = { t: 0, top: at.y - H / 2, W, H, stir: null };
  for (let i = 0; i < seconds * 60; i++) {
    w.t = i * DT;
    const s = stir?.();
    w.stir = s ? { ...s, age: 0 } : null;
    stepFloor(f, w, DT);
    each?.();
  }
}

describe("the seabed's residents", () => {
  it("is the same reef for the same seed", () => {
    expect(floor().dwellers).toEqual(floor().dwellers);
  });

  it("growing the page moves nobody", () => {
    const f = floor(2000);
    const before = f.dwellers.map(where);
    growFloor(f, W, 4000);
    expect(f.dwellers.length).toBeGreaterThan(before.length);
    expect(f.dwellers.slice(0, before.length).map(where)).toEqual(before);
    // And it's the reef it would have been from the start.
    expect(f.dwellers.map(where)).toEqual(floor(4000).dwellers.map(where));
  });

  it("opens with a crab, a seahorse and a clam in clear water", () => {
    const desk = floor().dwellers.filter((d) => d.y < H && d.x > W * 0.55 && d.x < W * 0.95);
    for (const k of ["crab", "seahorse", "clam"]) expect(desk.some((d) => d.kind === k)).toBe(true);
    const phone = floor(6000, 390, 844).dwellers.filter((d) => d.y > 844 * 0.6 && d.y < 844 && d.x > 20 && d.x < 370);
    for (const k of ["crab", "seahorse", "clam"]) expect(phone.some((d) => d.kind === k)).toBe(true);
  });

  it("has all six kinds, a handful at a time", () => {
    const f = floor(4000);
    for (const k of ["crab", "seahorse", "octopus", "eels", "clam", "starfish"] as const) expect(of(f, k).length).toBeGreaterThan(0);
    for (let top = 0; top < 3000; top += 450) {
      const seen = f.dwellers.filter((d) => d.y > top && d.y < top + H).length;
      expect(seen).toBeGreaterThanOrEqual(4);
      expect(seen).toBeLessThanOrEqual(14);
    }
  });

  it("keeps to the edges, like the reef", () => {
    const all = floor(8000).dwellers.slice(3);
    const outer = all.filter((d) => d.x < W * 0.15 || d.x > W * 0.85).length;
    const middle = all.filter((d) => d.x > W * 0.35 && d.x < W * 0.65).length;
    expect(outer).toBeGreaterThanOrEqual(middle * 2);
  });

  it("puts each where it lives", () => {
    const f = floor(8000);
    const near = (d: Dweller, kinds: string[]) => Math.min(...f.corals.filter((c) => kinds.includes(c.kind)).map((c) => Math.hypot(c.x - d.x, c.y - d.y)));
    // The opening three are placed for the view and bring their own weed.
    for (const d of f.dwellers.slice(3)) {
      if (d.kind === "seahorse") expect(near(d, ["grass", "fan"])).toBeLessThan(40);
      if (d.kind === "eels") expect(Math.min(...f.corals.map((c) => Math.hypot(c.x - d.x, c.y - d.y)))).toBeGreaterThan(60);
    }
  });

  it("crabs stay near home", () => {
    const f = floor();
    const crab = of(f, "crab")[0];
    let far = 0, moved = 0, px = crab.x;
    run(f, 120, crab, undefined, () => {
      far = Math.max(far, Math.hypot(crab.x - crab.homeX, crab.y - crab.homeY));
      moved += Math.abs(crab.x - px);
      px = crab.x;
    });
    expect(far).toBeLessThan(170);
    expect(moved).toBeGreaterThan(100);
  });

  it("crabs run from a hand", () => {
    const f = floor();
    const crab = of(f, "crab")[0];
    const x = crab.x, y = crab.y;
    let shown = 0;
    run(f, 4, crab, () => ({ x: x + 20, y }), () => (shown = Math.max(shown, crab.alarm)));
    expect(shown).toBeGreaterThan(0.8);
    expect(Math.hypot(crab.x - x, crab.y - y)).toBeGreaterThan(100);
  });

  it("takes fright once, then settles", () => {
    const f = floor();
    const clam = of(f, "clam")[0];
    let calm = 0, was = 1;
    run(f, 20, clam, () => ({ x: clam.x, y: clam.y }), () => {
      const now = clam.alarm < 0.1 ? 1 : 0;
      if (now && !was) calm++;
      was = now;
    });
    expect(calm).toBeGreaterThanOrEqual(2);
  });

  it("the octopus gets away, behind its ink", () => {
    const f = floor(8000);
    const o = of(f, "octopus")[0];
    const x = o.x, y = o.y;
    let once = true, puffs = 0;
    run(f, 6, o, () => (once ? ((once = false), { x, y }) : null), () => (puffs = Math.max(puffs, f.puffs.length)));
    expect(puffs).toBe(1);
    expect(f.puffs).toHaveLength(0);
    expect(Math.hypot(o.x - x, o.y - y)).toBeGreaterThan(80);
  });

  it("does nothing off screen", () => {
    const f = floor();
    const low = f.dwellers.filter((d) => d.y > 2500);
    const before = JSON.stringify(low);
    run(f, 10, { x: W / 2, y: H / 2 });
    expect(JSON.stringify(low)).toBe(before);
  });

  it("can't be chased off the sand", () => {
    const f = createFloor(W, 3000, H);
    for (const kind of ["crab", "octopus"]) {
      const d = f.dwellers.find((x) => x.kind === kind)!;
      for (let i = 0; i < 60 * 90; i++) {
        // Always from below, so it only ever runs up.
        stepFloor(f, { t: i / 60, top: d.y - H / 2, H, W, stir: { x: d.x, y: d.y + 40, age: 0 } }, 1 / 60);
        expect(d.y).toBeGreaterThan(0);
      }
    }
  });
});
