import { describe, expect, it } from "vitest";
import { scenesIn } from "./scenes";

const H = 900, W = 1440;
const box = (name: string, y: number, h = 300) => ({ name, x: 600, y, w: 560, h });

describe("which project the sea acts out", () => {
  it("gathers for a drawing that's well in view", () => {
    expect(scenesIn([box("csn", 300)], W, H).csn).toBeTruthy();
    expect(scenesIn([box("csn", 760)], W, H).csn).toBeFalsy();
    expect(scenesIn([box("csn", -200)], W, H).csn).toBeFalsy();
  });
  it("sails the boat while any of its lane shows", () => {
    expect(scenesIn([box("flavoland", 880, 100)], W, H).flavoland).toBeTruthy();
    expect(scenesIn([box("flavoland", 905, 100)], W, H).flavoland).toBeFalsy();
  });
  it("ignores scenes it doesn't know", () => {
    expect(scenesIn([box("mystery", 300)], W, H)).toEqual({});
  });
});
