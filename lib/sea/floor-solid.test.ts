import { describe, expect, it } from "vitest";
import { createFloor, type DwellerKind } from "./floor-life";
import { sculptFloor } from "./floor-solid";
import { createSolid, SOLID_STRIDE } from "./solid";

const kinds: DwellerKind[] = ["crab", "seahorse", "octopus", "eels", "clam", "starfish"];

describe("the seabed's residents, in the round", () => {
  for (const kind of kinds)
    for (const alarm of [0, 0.5, 1])
      it(`${kind} is a whole body, alarm ${alarm}`, () => {
        const f = createFloor(1440, 8000, 900);
        const d = f.dwellers.find((x) => x.kind === kind)!;
        f.dwellers = [{ ...d, alarm, state: alarm ? "flee" : "rest" }];
        const s = createSolid();
        sculptFloor(s, f, d.y - 450, 900, 12.3);
        expect(s.nv).toBeGreaterThan(100);
        expect(s.nv).toBeLessThan(4200);
        let high = 0;
        for (let i = 0; i < s.nv; i++) {
          const o = i * SOLID_STRIDE, [x, y, z, nx, ny, nz, r, g, b] = s.v.subarray(o, o + 9);
          expect([x, y, z].every(Number.isFinite)).toBe(true);
          expect(Math.abs(Math.hypot(nx, ny, nz) - 1)).toBeLessThan(0.02);
          expect(Math.min(r, g, b)).toBeGreaterThanOrEqual(0);
          expect(Math.hypot(x - d.x, y - d.y)).toBeLessThan(d.size * 1.4);
          high = Math.max(high, z);
        }
        // Really standing up off the sand, not a flat drawing.
        if (!(kind === "eels" && alarm === 1)) expect(high / d.size).toBeGreaterThan(0.12);
        for (let i = 0; i < s.ni; i++) expect(s.i[i]).toBeLessThan(s.nv);
      });

  it("fits a full screen with room to spare", () => {
    const f = createFloor(1920, 8000, 1080);
    const s = createSolid();
    for (let top = 0; top < 6800; top += 200) {
      sculptFloor(s, f, top, 1080, 1);
      expect(s.nv).toBeLessThan(45000);
    }
  });

  it("leaves nobody half built, however big the window", () => {
    const f = createFloor(3840, 9000, 2400), small = createSolid(500), large = createSolid(200000);
    for (const top of [0, 1500, 4000]) {
      sculptFloor(small, f, top, 2400, 3);
      sculptFloor(large, f, top, 2400, 3);
      expect(large.nv).toBeGreaterThan(40000);
      expect([small.nv, small.ni]).toEqual([large.nv, large.ni]);
      expect(small.v.slice(0, 13 * 2000)).toEqual(large.v.slice(0, 13 * 2000));
    }
  });
});
