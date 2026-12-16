import { describe, expect, it } from "vitest";
import { createPod, TILT } from "./dolphins";
import { createFloor } from "./floor-life";
import { inView, nearestOf, spotOf, touched, type Creature } from "./hit";
import { GUIDE } from "./guide";
import { cast } from "./swim";
import { heightOf } from "./swimmers";

const W = 1440, H = 900;
const sea = (w = W, h = H) => ({ animals: cast(w, h), pod: createPod(w, h), floor: createFloor(w, 4000, h) });
const view = (s = sea(), top = 0, night = 1) => inView(s.animals, s.pod, s.floor, top, W, H, night);

describe("who is under a finger", () => {
  it("finds an animal where it's drawn, not where it swims", () => {
    const s = sea();
    const ray = s.animals.find((f) => f.kind === "ray")!;
    ray.spine.fill(0);
    for (let i = 0; i < ray.spine.length / 2; i++) [ray.spine[i * 2], ray.spine[i * 2 + 1]] = [700 + i * 18, 400];
    const only = inView([ray], { ...s.pod, dolphins: [] }, null, 0, W, H, 1);
    expect(touched(only, 760, 400 - heightOf(ray) * TILT)?.kind).toBe("ray");
    expect(touched(only, 760, 400 + ray.len)).toBeNull();
  });
  it("gives the smallest fish a fingertip of room", () => {
    for (const s of view()) expect(s.r).toBeGreaterThanOrEqual(22);
  });
  it("touches nobody in open water", () => {
    expect(touched([], 10, 10)).toBeNull();
    const far = view().filter((s) => spotOf(s).x > 600);
    expect(touched(far, 2, 2)).toBeNull();
  });
  it("scrolls with the seabed", () => {
    const s = sea();
    const crab = s.floor.dwellers.find((d) => d.kind === "crab")!;
    const at = (top: number) => touched(inView([], { ...s.pod, dolphins: [] }, s.floor, top, W, H, 1), crab.x, crab.y - top)?.who;
    expect(at(0)).toBe(crab);
    expect(at(crab.y - 300)).toBe(crab);
  });
  it("hides the night's jellyfish by day", () => {
    const s = sea();
    const late = s.animals.filter((f) => f.nocturnal);
    expect(late.length).toBeGreaterThan(0);
    const who = new Set(view(s, 0, 0).map((v) => v.who));
    for (const f of late) expect(who.has(f)).toBe(false);
  });
  it("points at the one nearest the middle", () => {
    const seen = view();
    const jelly = nearestOf(seen, "jelly", W, H)!;
    const d = (s: typeof jelly) => Math.hypot(spotOf(s).x - W / 2, spotOf(s).y - H / 2);
    for (const s of seen) if (s.kind === "jelly") expect(d(jelly)).toBeLessThanOrEqual(d(s));
    expect(nearestOf([], "jelly", W, H)).toBeNull();
  });
  it("has an entry in the guide for everyone", () => {
    const s = sea();
    const all = new Set<Creature>([...s.animals.map((f) => f.kind), ...s.floor.dwellers.map((d) => d.kind), "dolphin"]);
    expect([...all].sort()).toEqual(Object.keys(GUIDE).sort());
    for (const { name, fact } of Object.values(GUIDE)) {
      expect(name.length).toBeGreaterThan(2);
      expect(fact).toMatch(/^[A-Z].*\.$/);
    }
  });
});
