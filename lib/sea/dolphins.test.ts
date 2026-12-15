import { describe, expect, it } from "vitest";
import { createPod, leapLane, requestLeap, scrollPod, stepPod, type Dolphin, type Pod, type PodWorld, type SeaEvent } from "./dolphins";
import type { Rect } from "./swim";

const W = 1440;
const H = 900;
const DT = 1 / 60;
const NAV: Rect = { x: 40, y: 24, w: 1360, h: 32 };
const HERO: Rect = { x: 120, y: 190, w: 560, h: 520 };
const DEG = 180 / Math.PI;

type Opts = { avoid?: Rect[]; scrolling?: boolean; dt?: number; w?: number; h?: number };

function run(pod: Pod, seconds: number, o: Opts = {}, each?: (events: SeaEvent[], t: number) => void) {
  const dt = o.dt ?? DT;
  const w: PodWorld = { W: o.w ?? W, H: o.h ?? H, t: 0, avoid: o.avoid ?? [], scrolling: o.scrolling ?? false };
  const all: SeaEvent[] = [];
  for (let i = 0; i < seconds / dt; i++) {
    w.t = i * dt;
    const events = stepPod(pod, w, dt);
    all.push(...events);
    each?.(events, w.t);
  }
  return all;
}

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Run until the first dolphin is in the air. */
function firstLeap(pod: Pod): Dolphin {
  requestLeap(pod);
  let d: Dolphin | undefined;
  for (let i = 0; i < 60 * 40 && !d; i++) {
    stepPod(pod, { W, H, t: i * DT, avoid: [], scrolling: false }, DT);
    d = pod.dolphins.find((x) => x.phase === "air");
  }
  if (!d) throw new Error("never leapt");
  return d;
}

describe("the dolphins", () => {
  it("leaps on a true arc", () => {
    const pod = createPod(W, H, 5);
    const d = firstLeap(pod);
    const from = [d.x, d.y];
    let peak = 0, air = 0, to = from;
    while (d.phase === "air") {
      peak = Math.max(peak, d.z / d.len);
      to = [d.x, d.y];
      air += DT;
      stepPod(pod, { W, H, t: 50 + air, avoid: [], scrolling: false }, DT);
    }
    expect(Math.abs(peak - 0.715)).toBeLessThan(0.03);
    expect(Math.abs(Math.hypot(to[0] - from[0], to[1] - from[1]) / d.len - 2.4)).toBeLessThan(0.1);
    expect(Math.abs(air - 1.21)).toBeLessThan(0.05);
  });

  it("goes in nose first", () => {
    const pod = createPod(W, H, 5);
    const d = firstLeap(pod);
    let pitch = 0, nose = 0, tail = 0;
    for (let t = 0; d.phase === "air"; t += DT) {
      pitch = d.pitch * DEG;
      nose = d.spine[2];
      tail = d.spine[d.spine.length - 1];
      stepPod(pod, { W, H, t: 50 + t, avoid: [], scrolling: false }, DT);
    }
    expect(Math.abs(pitch + 50)).toBeLessThan(4);
    expect(nose).toBeLessThan(tail);
  });

  it("finds room beside the hero's text", () => {
    const pod = createPod(W, H);
    const exits = run(pod, 120, { avoid: [NAV, HERO] }).filter((e) => e.type === "exit");
    expect(exits.length).toBeGreaterThanOrEqual(4);
    for (const e of exits) {
      const lane = leapLane(e.x, e.y, e.a, e.len);
      expect(overlaps(lane, HERO)).toBe(false);
      expect(overlaps(lane, NAV)).toBe(false);
    }
  });

  it("never leaps where text fills the page", () => {
    const rows = Array.from({ length: 15 }, (_, i) => ({ x: 60, y: i * 60, w: W - 120, h: 24 }));
    const pod = createPod(W, H);
    const events = run(pod, 120, { avoid: rows });
    expect(events.filter((e) => e.type === "exit")).toHaveLength(0);
    expect(pod.dolphins.some((d) => d.phase === "runup")).toBe(false);
  });

  it("does not start a leap while scrolling", () => {
    expect(run(createPod(W, H), 60, { scrolling: true }).filter((e) => e.type === "exit")).toHaveLength(0);
  });

  it("leaps up to three together, never more", () => {
    const pod = createPod(W, H, 3);
    let most = 0;
    run(pod, 600, {}, () => {
      most = Math.max(most, pod.dolphins.filter((d) => d.phase === "air").length);
    });
    expect(most).toBe(3);
  });

  it("gives each other room", () => {
    const pod = createPod(W, H);
    let close = 0, n = 0;
    run(pod, 240, { avoid: [NAV, HERO] }, () => {
      n++;
      const ds = pod.dolphins;
      if (ds.some((a, i) => ds.some((b, j) => j > i && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < a.len * 0.4))) close++;
    });
    expect(close / n).toBeLessThan(0.02);
  });

  it("breathes", () => {
    const breaths = run(createPod(W, H), 60).filter((e) => e.type === "breath");
    expect(breaths.length).toBeGreaterThanOrEqual(6);
  });

  it("stays with the pod, and near the screen", () => {
    const pod = createPod(W, H);
    let far = 0, n = 0;
    run(pod, 120, { avoid: [NAV, HERO] }, (_, t) => {
      if (t < 20) return;
      n++;
      const cx = pod.dolphins.reduce((s, d) => s + d.x, 0) / pod.dolphins.length;
      const cy = pod.dolphins.reduce((s, d) => s + d.y, 0) / pod.dolphins.length;
      if (pod.dolphins.some((d) => Math.hypot(d.x - cx, d.y - cy) > d.len * 5)) far++;
      for (const d of pod.dolphins) expect(Math.abs(d.x - W / 2)).toBeLessThan(W * 1.2);
    });
    expect(far / n).toBeLessThan(0.1);
  });

  it("a scroll moves the whole animal", () => {
    const pod = createPod(W, H, 5);
    const d = firstLeap(pod);
    const y = d.y, z = d.z, spine = Array.from(d.spine);
    scrollPod(pod, 100);
    expect(d.y).toBeCloseTo(y - 100, 3);
    expect(d.z).toBe(z);
    for (let i = 0; i < spine.length; i++) expect(d.spine[i]).toBeCloseTo(spine[i] - (i % 3 === 1 ? 100 : 0), 2);
  });

  it("survives a long frame", () => {
    const pod = createPod(W, H);
    let prev = pod.dolphins.map((d) => [d.x, d.y, d.z]);
    run(pod, 60, { dt: 0.1 }, () => {
      pod.dolphins.forEach((d, i) => {
        expect([d.x, d.y, d.z, d.a, d.pitch, d.roll, ...d.spine].every(Number.isFinite)).toBe(true);
        expect(Math.hypot(d.x - prev[i][0], d.y - prev[i][1], d.z - prev[i][2])).toBeLessThan(0.6 * d.len);
      });
      prev = pod.dolphins.map((d) => [d.x, d.y, d.z]);
    });
  });

  it("sends a smaller pod to phones", () => {
    expect(createPod(390, 844).dolphins).toHaveLength(3);
    expect(createPod(W, H).dolphins).toHaveLength(5);
  });

  it("leaps below the hero's text on a phone", () => {
    const text: Rect = { x: 24, y: 110, w: 342, h: 330 };
    const exits = run(createPod(390, 844), 180, { w: 390, h: 844, avoid: [text] }).filter((e) => e.type === "exit");
    expect(exits.length).toBeGreaterThanOrEqual(2);
    for (const e of exits) expect(overlaps(leapLane(e.x, e.y, e.a, e.len), text)).toBe(false);
  });
});
