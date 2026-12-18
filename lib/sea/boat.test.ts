import { describe, expect, it } from "vitest";
import { boatAt, boatLength, BEAM, buildBoat } from "./boat";

const lane = { x: 0, y: 2000, w: 1440, h: 120 };

describe("the Flavoland ship", () => {
  it("stays in its lane, hull and all", () => {
    for (const W of [1440, 390]) {
      const L = { ...lane, w: W }, len = boatLength(W);
      for (let t = 0; t < 200; t += 0.25) {
        const b = boatAt(L, W, t);
        const half = (len * BEAM) / 2 + len * 0.5 * Math.abs(Math.sin(b.turn));
        expect(b.y - half, `${W}px at ${t}s`).toBeGreaterThanOrEqual(L.y);
        expect(b.y + half).toBeLessThanOrEqual(L.y + L.h);
      }
    }
  });
  it("comes in from one side and leaves by the other, then comes round again", () => {
    const xs = Array.from({ length: 400 }, (_, i) => boatAt(lane, 1440, i * 0.25).x);
    const len = boatLength(1440);
    expect(Math.min(...xs)).toBeLessThan(-len / 2);
    expect(Math.max(...xs)).toBeGreaterThan(1440 + len / 2);
    expect(xs[1]).toBeGreaterThan(xs[0]);
    // A crossing takes long enough to notice, and not so long people leave first.
    const across = xs.findIndex((x) => x > 1440 + len / 2) * 0.25;
    expect(across).toBeGreaterThan(8);
    expect(across).toBeLessThan(20);
  });
  it("points the way it's going", () => {
    for (let t = 0; t < 60; t += 0.5) expect(Math.abs(boatAt(lane, 1440, t).turn)).toBeLessThan(0.2);
  });
  it("rides the swell", () => {
    const bobs = Array.from({ length: 40 }, (_, i) => boatAt(lane, 1440, i * 0.2).bob);
    expect(Math.max(...bobs) - Math.min(...bobs)).toBeGreaterThan(0.5);
  });
  it("is moored in plain view when nothing moves", () => {
    const b = boatAt(lane, 1440, 0, true);
    expect(b.x).toBeGreaterThan(boatLength(1440));
    expect(b.x).toBeLessThan(1440 - boatLength(1440));
    expect(boatAt(lane, 1440, 30, true)).toEqual(b);
  });
  it("crosses a phone about as quickly as a desktop", () => {
    const L = { ...lane, w: 390 }, len = boatLength(390);
    const xs = Array.from({ length: 200 }, (_, i) => boatAt(L, 390, i * 0.25).x);
    const across = xs.findIndex((x) => x > 390 + len / 2) * 0.25;
    expect(across).toBeGreaterThan(8);
    expect(across).toBeLessThan(20);
  });
  it("carries a deck stacked with containers, the bridge standing tallest at the stern", () => {
    const s = buildBoat();
    let top = -Infinity, topX = 0;
    for (let i = 0; i < s.nv; i++) if (s.v[i * 13 + 2] > top) [top, topX] = [s.v[i * 13 + 2], s.v[i * 13]];
    expect(top).toBeGreaterThan(20);
    expect(topX).toBeLessThan(-30);
  });
  it("is built a hundred units long, floating with some of it under", () => {
    const s = buildBoat();
    expect(s.ni).toBeGreaterThan(300);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, y1 = 0;
    for (let i = 0; i < s.nv; i++) {
      x0 = Math.min(x0, s.v[i * 13]);
      x1 = Math.max(x1, s.v[i * 13]);
      y1 = Math.max(y1, Math.abs(s.v[i * 13 + 1]));
      z0 = Math.min(z0, s.v[i * 13 + 2]);
    }
    expect(x1 - x0).toBeCloseTo(100, -1);
    expect(y1 * 2).toBeLessThanOrEqual(100 * BEAM + 0.5);
    expect(z0).toBeLessThan(0);
  });
});
