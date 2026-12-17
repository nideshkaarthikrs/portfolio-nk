import { describe, expect, it } from "vitest";
import { GUIDE } from "../sea/guide";
import type { Creature } from "../sea/hit";
import { DRUMS, KIT, lasts } from "./kit";

const everyone = Object.keys(GUIDE) as Creature[];
const pitch = (who: Creature) => {
  const tone = DRUMS[KIT[who].drum].find((l) => l.type === "tone");
  return (tone?.to ?? 0) * KIT[who].tune;
};

describe("the kit", () => {
  it("gives everyone in the reef a drum that makes a sound", () => {
    for (const who of everyone) expect(DRUMS[KIT[who].drum].length, who).toBeGreaterThan(0);
  });
  it("gives no two animals the same sound", () => {
    const sounds = everyone.map((who) => `${KIT[who].drum}@${KIT[who].tune}`);
    expect(new Set(sounds).size).toBe(everyone.length);
  });
  it("uses every drum", () => {
    expect(new Set(everyone.map((who) => KIT[who].drum))).toEqual(new Set(Object.keys(DRUMS)));
  });
  it("tunes the toms down as the animals get bigger", () => {
    expect(pitch("angel")).toBeGreaterThan(pitch("parrot"));
    expect(pitch("parrot")).toBeGreaterThan(pitch("octopus"));
    expect(pitch("octopus")).toBeGreaterThan(pitch("dolphin"));
  });
  it("rings the cymbals longest and never past three seconds", () => {
    const longest = (Object.keys(DRUMS) as (keyof typeof DRUMS)[]).sort((a, b) => lasts(b) - lasts(a));
    expect(longest.slice(0, 2).sort()).toEqual(["crash", "ride"]);
    expect(lasts(longest[0])).toBeLessThanOrEqual(3);
  });
});
