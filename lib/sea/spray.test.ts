import { describe, expect, it } from "vitest";
import type { SeaEvent } from "./dolphins";
import { createSpray, emit, MAX_SPRAY, scrollSpray, STRIDE, stepSpray } from "./spray";
import { rng } from "./swim";

const at = (type: SeaEvent["type"]): SeaEvent => ({ type, x: 500, y: 400, a: Math.PI, len: 200 });
const G = 780;

describe("the spray", () => {
  it("never overflows", () => {
    const s = createSpray(), r = rng(1);
    for (let i = 0; i < 10; i++) emit(s, at("entry"), r);
    expect(s.count).toBe(MAX_SPRAY);
    expect(s.data.length).toBe(MAX_SPRAY * STRIDE);
  });

  it("falls back into the sea and is gone", () => {
    const s = createSpray();
    emit(s, at("entry"), rng(1));
    for (let i = 0; i < 240; i++) {
      stepSpray(s, G, 1 / 60);
      for (let k = 0; k < s.count; k++) expect(s.data[k * STRIDE + 2]).toBeGreaterThanOrEqual(0);
    }
    expect(s.count).toBe(0);
  });

  it("splashes more going in than coming out, and not at all for a bulge", () => {
    const n = (t: SeaEvent["type"]) => {
      const s = createSpray();
      emit(s, at(t), rng(1));
      return s.count;
    };
    expect(n("entry")).toBeGreaterThan(n("exit"));
    expect(n("exit")).toBeGreaterThan(n("breath"));
    expect(n("breath")).toBeGreaterThan(0);
    expect(n("bulge")).toBe(0);
  });

  it("can be kept lighter for phones", () => {
    const s = createSpray(200), r = rng(1);
    for (let i = 0; i < 5; i++) emit(s, at("entry"), r);
    expect(s.count).toBe(200);
  });

  it("moves up the screen with a scroll, nothing else", () => {
    const s = createSpray();
    emit(s, at("exit"), rng(1));
    const before = s.data.slice(0, s.count * STRIDE);
    scrollSpray(s, 50);
    for (let i = 0; i < before.length; i++) expect(s.data[i]).toBeCloseTo(before[i] - (i % STRIDE === 1 ? 50 : 0), 2);
  });

  it("is the same spray for the same seed", () => {
    const a = createSpray(), b = createSpray();
    emit(a, at("entry"), rng(9));
    emit(b, at("entry"), rng(9));
    expect(a.data).toEqual(b.data);
  });
});
