import { describe, expect, it } from "vitest";
import { buildSwimmer, PART, KINDS, SWIMMER_STRIDE } from "./swimmer-mesh";
import { INSTANCE, layOut } from "./swimmers";
import { cast } from "./swim";

const meshes = new Map(KINDS.map((k) => [k, buildSwimmer(k)]));
const each = (kind: (typeof KINDS)[number], f: (v: Float32Array) => void) => {
  const { vertices, indices } = meshes.get(kind)!;
  for (const i of indices) f(vertices.subarray(i * SWIMMER_STRIDE, (i + 1) * SWIMMER_STRIDE));
};

describe("the swimmers' bodies", () => {
  it.each(KINDS)("%s is whole, even on both sides, and about a body long", (kind) => {
    let lo = Infinity, hi = -Infinity, left = 0, right = 0, parts = 0;
    expect(meshes.get(kind)!.indices.length).toBeGreaterThan(300);
    expect(meshes.get(kind)!.vertices.length / SWIMMER_STRIDE).toBeLessThan(8000);
    each(kind, (v) => {
      expect(v.every(Number.isFinite)).toBe(true);
      expect(Math.hypot(v[4], v[5], v[6])).toBeCloseTo(1, 2);
      if (v[7] < 0) return; // a jellyfish's halo
      lo = Math.min(lo, v[0]);
      hi = Math.max(hi, v[0]);
      left = Math.max(left, -v[1]);
      right = Math.max(right, v[1]);
      if (v[3] !== PART.body) parts++;
    });
    expect(lo).toBeGreaterThan(-0.1);
    expect(lo).toBeLessThan(0.05);
    expect(hi).toBeGreaterThan(0.9);
    expect(hi).toBeLessThan(1.35);
    expect(Math.abs(left - right)).toBeLessThan(0.03);
    if (kind !== "shark") expect(parts).toBeGreaterThan(0);
  });

  it("are light enough to send once", () => {
    expect([...meshes.values()].reduce((n, m) => n + m.vertices.length / SWIMMER_STRIDE, 0)).toBeLessThan(45000);
    expect(meshes.get("anthias")!.indices.length / 3).toBeLessThan(1100);
  });
});

describe("laying them out", () => {
  const fish = cast(1440, 900);
  it("sends everyone in view once, grouped by kind", () => {
    const day = layOut(fish, 1440, 900, 0);
    let n = 0;
    for (const kind of KINDS) {
      const { first, count } = day.groups[kind];
      expect(first).toBe(n);
      n += count;
    }
    expect(n).toBe(day.count);
    expect(day.data.subarray(0, n * INSTANCE).every(Number.isFinite)).toBe(true);
  });
  it("keeps some jellyfish for the night", () => {
    for (const f of fish) if (f.kind === "jelly") [f.x, f.y] = [700, 450];
    expect(layOut(fish, 1440, 900, 0).groups.jelly.count).toBe(5);
    expect(layOut(fish, 1440, 900, 1).groups.jelly.count).toBe(9);
  });
});
