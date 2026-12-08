import { describe, expect, it } from "vitest";
import { INK, MUTED, contrast, hex, scrollToDay, scrollToDepth, toneAt, waterAt } from "./day";

const days = Array.from({ length: 21 }, (_, i) => i / 20);

describe("day palette", () => {
  // The crossover between dark and light ink can't pass both; it is placed
  // where the hero is already leaving the screen (see DESIGN.md).
  const crossover = (d: number) => d > 0.36 && d < 0.47;

  it("keeps the ink at AA on the water all day", () => {
    for (const d of days) {
      const w = waterAt(d);
      const tone = toneAt(d);
      const c = contrast(hex(INK[tone]), w);
      expect(c, `ink at day ${d}`).toBeGreaterThanOrEqual(crossover(d) ? 3 : 4.5);
    }
  });

  it("keeps muted text at AA outside the crossover", () => {
    for (const d of days) {
      if (crossover(d)) continue;
      const tone = toneAt(d);
      expect(contrast(hex(MUTED[tone]), waterAt(d)), `muted at day ${d}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("is dark ink at noon and light at night", () => {
    expect(toneAt(0)).toBe("dark");
    expect(toneAt(1)).toBe("light");
  });
});

describe("scroll mapping", () => {
  it("holds noon through the top of the hero", () => {
    expect(scrollToDay(0, 900, 6000)).toBe(0);
    expect(scrollToDay(200, 900, 6000)).toBe(0);
  });
  it("reaches dusk as the hero leaves and night at the end", () => {
    expect(scrollToDay(900, 900, 6000)).toBeCloseTo(0.5);
    expect(scrollToDay(6000, 900, 6000)).toBeCloseTo(1);
  });
  it("only crosses the ink flip once most of the hero is gone", () => {
    const flip = [...Array(901).keys()].find((y) => toneAt(scrollToDay(y, 900, 6000)) === "light")!;
    expect(flip / 900).toBeGreaterThan(0.7);
  });
  it("leaves the walls behind within the first screen", () => {
    expect(scrollToDepth(0, 900)).toBe(0);
    expect(scrollToDepth(990, 900)).toBeCloseTo(1);
  });
});
