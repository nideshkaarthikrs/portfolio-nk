import { describe, expect, it } from "vitest";
import { density, layout } from "./reef";

describe("the reef layout", () => {
  it("is the same every time for a seed", () => {
    expect(layout(1440, 3000, 5)).toEqual(layout(1440, 3000, 5));
  });

  it("grows along the edges and stays thin down the middle, where text runs", () => {
    expect(density(0.02)).toBeGreaterThan(0.8);
    expect(density(0.5)).toBeLessThan(0.2);
    const reef = layout(1440, 4000, 5);
    const middle = reef.filter((k) => k.x > 1440 * 0.35 && k.x < 1440 * 0.65).length;
    const edges = reef.filter((k) => k.x < 1440 * 0.15 || k.x > 1440 * 0.85).length;
    expect(edges).toBeGreaterThan(middle * 2);
  });
});
