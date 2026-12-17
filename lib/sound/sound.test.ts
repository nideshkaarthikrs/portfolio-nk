import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Web Audio isn't in Node, so stand in for the browser and count what starts. */
let made = 0, started = 0;
const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
const node = () => ({
  gain: param(), frequency: param(), Q: param(), pan: param(), threshold: param(), ratio: param(), attack: param(), release: param(), knee: param(), playbackRate: param(),
  connect: (to: unknown) => to,
  start: () => void started++,
  stop() {},
});
class FakeAudio {
  currentTime = 0;
  sampleRate = 8000;
  state = "running";
  destination = node();
  constructor() {
    made++;
  }
  resume = async () => void (this.state = "running");
  suspend = async () => void (this.state = "suspended");
  createGain = node;
  createOscillator = node;
  createBiquadFilter = node;
  createBufferSource = node;
  createStereoPanner = node;
  createDynamicsCompressor = node;
  createConvolver = node;
  createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) });
}

/** Each test is a fresh visit. */
const visit = async () => (await import("./sound")).sound;

beforeEach(() => {
  made = started = 0;
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", FakeAudio);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("sound", () => {
  it("stays off, and makes nothing, until it's asked for", async () => {
    const sound = await visit();
    const bus = await import("../water/bus");
    bus.life.tapped({ kind: "turtle", x: 1, y: 1, r: 1 });
    sound.play("crab");
    expect([sound.on, made, started]).toEqual([false, 0, 0]);
  });
  it("answers a tap once it's on, and not after it's off", async () => {
    const sound = await visit();
    const bus = await import("../water/bus");
    const hit = () => bus.life.tapped({ kind: "turtle", x: 1, y: 1, r: 1 });
    sound.set(true);
    const before = started;
    hit();
    expect(started).toBeGreaterThan(before);
    sound.set(false);
    const after = started;
    hit();
    expect(started).toBe(after);
  });
  it("plays a short fill as it comes on, so people know it worked", async () => {
    const sound = await visit();
    sound.set(true);
    expect(started).toBeGreaterThan(2);
  });
  it("keeps one audio engine however often it's switched", async () => {
    const sound = await visit();
    for (const on of [true, false, true, false, true]) sound.set(on);
    expect(made).toBe(1);
  });
  it("stays on if it's switched back before the old sound has faded", async () => {
    const sound = await visit();
    sound.set(true);
    sound.set(false);
    sound.set(true);
    vi.runAllTimers();
    const before = started;
    sound.play("crab");
    expect(sound.on).toBe(true);
    expect(sound.awake).toBe(true);
    expect(started).toBeGreaterThan(before);
  });
  it("stays off where the browser can't make sound", async () => {
    vi.stubGlobal("AudioContext", class {
      constructor() {
        throw new Error("no audio");
      }
    });
    const sound = await visit();
    sound.set(true);
    expect(sound.on).toBe(false);
  });
});
