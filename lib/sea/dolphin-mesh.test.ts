import { describe, expect, it } from "vitest";
import { buildDolphin } from "./dolphin-mesh";

const { vertices, indices } = buildDolphin();
const verts = Array.from({ length: vertices.length / 7 }, (_, i) => {
  const [s, side, up, ns, nside, nup, part] = vertices.subarray(i * 7, i * 7 + 7);
  return { s, side, up, ns, nside, nup, part };
});
const part = (p: number) => verts.filter((v) => v.part === p);

describe("the dolphin's body", () => {
  it("is light, and whole", () => {
    expect(indices.length / 3).toBeLessThan(6000);
    expect(Math.max(...indices)).toBeLessThan(verts.length);
    for (const p of [0, 1, 2, 3]) expect(part(p).length).toBeGreaterThan(0);
    expect(vertices.every(Number.isFinite)).toBe(true);
  });

  it("has unit normals", () => {
    for (const v of verts) expect(Math.abs(Math.hypot(v.ns, v.nside, v.nup) - 1)).toBeLessThan(0.01);
  });

  it("is the same on both sides", () => {
    const key = (s: number, side: number, up: number, p: number) => [s, side, up, p].map((x) => (Math.round(x * 1e4) || 0)).join();
    const all = new Set(verts.map((v) => key(v.s, v.side, v.up, v.part)));
    for (const v of verts) expect(all.has(key(v.s, -v.side, v.up, v.part))).toBe(true);
  });

  it("faces outward", () => {
    for (const v of part(0)) {
      if (Math.hypot(v.side, v.up) < 0.004) continue;
      expect(v.side * v.nside + v.up * v.nup).toBeGreaterThan(0);
    }
  });

  it("is widest just behind the flippers", () => {
    const widest = part(0).reduce((a, b) => (b.side > a.side ? b : a));
    expect(widest.s).toBeGreaterThan(0.33);
    expect(widest.s).toBeLessThan(0.43);
  });

  it("has flat, wide flukes", () => {
    const f = part(3);
    const sides = f.map((v) => v.side), ups = f.map((v) => v.up);
    expect(Math.abs(Math.max(...sides) - Math.min(...sides) - 0.24)).toBeLessThan(0.01);
    expect(Math.max(...ups) - Math.min(...ups)).toBeLessThan(0.03);
  });
});
