import { describe, expect, it } from "vitest";
import { DUSK_AT, HALO, SIGNAL, haloAt, INK, MUTED, contrast, easeDay, hex, scrollToDay, scrollToDepth, startAt, toneAt, warmAt, WATCHES, waterAt } from "./day";

const days = Array.from({ length: 21 }, (_, i) => i / 20);

describe("day palette", () => {
  // Mid-tone water can't give AA to both dark and light text. The colour
  // stops keep that stretch short (see DESIGN.md); there we hold large-text
  // contrast for ink and a floor for muted.
  const crossover = (d: number) => d > 0.26 && d < 0.37;
  const mutedCrossover = (d: number) => d > 0.22 && d < 0.43;

  it("keeps the ink at AA on the water all day", () => {
    for (const d of days) {
      const w = waterAt(d);
      const tone = toneAt(d);
      const c = contrast(hex(INK[tone]), w);
      expect(c, `ink at day ${d}`).toBeGreaterThanOrEqual(crossover(d) ? 3.2 : 4.5);
    }
  });

  it("keeps muted text at AA outside the mid-tones", () => {
    for (const d of days) {
      const tone = toneAt(d);
      expect(contrast(hex(MUTED[tone]), waterAt(d)), `muted at day ${d}`).toBeGreaterThanOrEqual(mutedCrossover(d) ? 2.4 : 4.5);
    }
  });

  it("lifts secondary text wherever muted would fall short", () => {
    for (const d of days) {
      const tone = toneAt(d);
      if (contrast(hex(MUTED[tone]), waterAt(d)) < 4.5) expect(haloAt(d), `halo at day ${d}`).toBeGreaterThan(0.25);
    }
  });

  it("gives every text colour strong contrast with its halo", () => {
    for (const tone of ["dark", "light"] as const) {
      const halo = hex(HALO[tone]);
      expect(contrast(hex(INK[tone]), halo), `ink ${tone}`).toBeGreaterThanOrEqual(7);
      expect(contrast(hex(MUTED[tone]), halo), `muted ${tone}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(hex(SIGNAL[tone]), halo), `signal ${tone}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("is dark ink at noon and light at night", () => {
    expect(toneAt(0)).toBe("dark");
    expect(toneAt(1)).toBe("light");
  });
});

describe("scroll mapping", () => {
  const vh = 900;
  const max = 6000;
  it("holds noon at the very top", () => {
    expect(scrollToDay(0, vh, max)).toBe(0);
    expect(scrollToDay(100, vh, max)).toBe(0);
  });
  it("reaches dusk after the afternoon and night at the end", () => {
    expect(scrollToDay(vh * DUSK_AT, vh, max)).toBeCloseTo(0.5);
    expect(scrollToDay(max, vh, max)).toBeCloseTo(1);
  });
  it("never turns the light faster than a gentle rate", () => {
    let prev = 0;
    for (let y = 0; y <= max; y += 10) {
      const d = scrollToDay(y, vh, max);
      // at most 0.012 of a day per 10px (about 1.1 per screen at the steepest)
      expect(d - prev, `at ${y}px`).toBeLessThan(0.012);
      expect(d).toBeGreaterThanOrEqual(prev);
      prev = d;
    }
  });
  it("only flips the ink once most of the hero is gone", () => {
    const flip = [...Array(3000).keys()].find((y) => toneAt(scrollToDay(y, vh, max)) === "light")!;
    expect(flip / vh).toBeGreaterThan(0.7);
  });
  it("leaves the walls behind within the first screen", () => {
    expect(scrollToDepth(0, vh)).toBe(0);
    expect(scrollToDepth(990, vh)).toBeCloseTo(1);
  });
  it("eases the shown day without overshooting", () => {
    let d = 0;
    for (let i = 0; i < 30; i++) d = easeDay(d, 0.5, 1 / 60);
    expect(d).toBeGreaterThan(0.1);
    expect(d).toBeLessThan(0.5);
  });
});

describe("the visitor's clock", () => {
  const vh = 900;
  const max = 6000;
  const hours = Array.from({ length: 96 }, (_, i) => i / 4);

  it("opens at noon in the middle of the day and by moonlight at night", () => {
    for (const h of [10, 12, 14.9]) expect(startAt(h)).toBe(0);
    for (const h of [21, 23, 0, 3, 4.9]) expect(startAt(h)).toBeGreaterThan(0.8);
    for (const h of [6, 18]) expect(startAt(h)).toBeCloseTo(0.5, 1);
  });
  it("copes with hours outside the day", () => {
    expect(startAt(24)).toBe(startAt(0));
    expect(startAt(-1)).toBe(startAt(23));
    expect(startAt(NaN)).toBe(0);
  });
  it("never rests where text is hardest to read", () => {
    for (const h of hours) {
      const d = startAt(h), tone = toneAt(d), w = waterAt(d);
      expect(contrast(hex(INK[tone]), w), `ink at ${h}h`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(hex(MUTED[tone]), w), `muted at ${h}h`).toBeGreaterThanOrEqual(4.5);
      expect(haloAt(d), `halo at ${h}h`).toBe(0);
    }
  });
  it("leaves noon's scroll exactly as it was", () => {
    for (let y = 0; y <= max; y += 100) expect(scrollToDay(y, vh, max, 0)).toBe(scrollToDay(y, vh, max));
  });
  it("always goes deeper into the night from wherever it starts", () => {
    for (const { start } of WATCHES) {
      expect(scrollToDay(0, vh, max, start)).toBeCloseTo(start);
      expect(scrollToDay(max, vh, max, start)).toBeCloseTo(1);
      let prev = start;
      for (let y = 0; y <= max; y += 10) {
        const d = scrollToDay(y, vh, max, start);
        expect(d).toBeGreaterThanOrEqual(prev - 1e-9);
        prev = d;
      }
    }
  });
  it("turns golden around dusk only", () => {
    expect(warmAt(0)).toBe(0);
    expect(warmAt(1)).toBe(0);
    expect(warmAt(startAt(18))).toBeGreaterThan(0.8);
    expect(warmAt(startAt(23))).toBe(0);
  });
});
