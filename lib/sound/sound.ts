"use client";

import { useSyncExternalStore } from "react";
import type { Creature, Spot } from "../sea/hit";
import { life, water } from "../water/bus";
import { hiss, KIT, strike, type Drum } from "./kit";

/**
 * The reef as a drum kit. Off on every visit: nothing is made, and nothing
 * listens, until someone turns it on.
 */

type Desk = { ctx: AudioContext; in: GainNode; noise: AudioBuffer };

/** What's heard as it comes on, so people know it worked: drum, tune, seconds in. */
const FILL: [Drum, number, number][] = [
  ["tom", 1.45, 0],
  ["tom", 1.1, 0.12],
  ["tom", 0.84, 0.24],
  ["kick", 1, 0.38],
  ["openhat", 1, 0.38],
];

let desk: Desk | null = null;
let on = false;
/** Whether it's been on at all this visit: the nav keeps a switch from then. */
let used = false;
let unplug: (() => void) | null = null;
let resting: ReturnType<typeof setTimeout> | undefined;

const heard = new Set<() => void>();
const listen = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};

function setUp(): Desk {
  const ctx = new AudioContext({ latencyHint: "interactive" });
  const input = ctx.createGain();
  // Fast tapping piles up: hold the loudest moments down.
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -10;
  limit.ratio.value = 8;
  limit.attack.value = 0.002;
  limit.release.value = 0.12;
  input.connect(limit).connect(ctx.destination);
  // A small room around it, so it doesn't sound like a calculator.
  const n = Math.round(ctx.sampleRate * 0.7);
  const echo = ctx.createBuffer(2, n, ctx.sampleRate);
  for (const side of [0, 1]) {
    const data = echo.getChannelData(side);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.5;
  }
  const room = ctx.createConvolver();
  room.buffer = echo;
  const send = ctx.createGain();
  send.gain.value = 0.14;
  input.connect(send).connect(room).connect(limit);
  return { ctx, in: input, noise: hiss(ctx) };
}

/** "playback" lets it be heard on an iPhone whose ringer is switched off. */
const session = (type: "playback" | "auto") => {
  const nav = globalThis.navigator as (Navigator & { audioSession?: { type: string } }) | undefined;
  if (nav?.audioSession) nav.audioSession.type = type;
};

/** One hit. A phone call or a locked screen can stop the engine: start it again. */
function hit(drum: Drum, tune: number, later = 0, side = 0) {
  if (!desk) return;
  const { ctx, noise } = desk;
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
  const pan = ctx.createStereoPanner();
  pan.pan.value = side;
  pan.connect(desk.in);
  // No drummer lands two the same.
  strike(ctx, pan, noise, drum, ctx.currentTime + later, tune * (0.985 + Math.random() * 0.03), 0.6 + Math.random() * 0.12);
}

export const sound = {
  get on() {
    return on;
  },
  /** Whether the engine is running, rather than resting. */
  get awake() {
    return desk?.ctx.state === "running";
  },
  set(next: boolean) {
    if (next === on) return;
    if (next) {
      clearTimeout(resting);
      try {
        session("playback");
        desk ??= setUp();
      } catch {
        return;
      }
      const { ctx } = desk;
      desk.in.gain.cancelScheduledValues(ctx.currentTime);
      desk.in.gain.setValueAtTime(1, ctx.currentTime);
      void ctx.resume().catch(() => {});
      for (const [drum, tune, later] of FILL) hit(drum, tune, later);
      unplug = life.onTap((t) => {
        sound.play(t.kind, t);
        water.drop(t.x, t.y, 0.05, t.r * 0.8);
      });
      used = true;
    } else {
      unplug?.();
      // Let it go quiet, then let the engine rest.
      desk?.in.gain.setTargetAtTime(0, desk.ctx.currentTime, 0.03);
      resting = setTimeout(() => {
        void desk?.ctx.suspend().catch(() => {});
        session("auto");
      }, 250);
    }
    on = next;
    heard.forEach((f) => f());
  },
  /** An animal's drum, from where it is on screen. */
  play(kind: Creature, at?: Spot) {
    if (!on) return;
    const { drum, tune } = KIT[kind];
    hit(drum, tune, 0, at ? Math.max(-1, Math.min(1, (at.x / globalThis.innerWidth) * 2 - 1)) * 0.6 || 0 : 0);
  },
};

export const useSound = () => useSyncExternalStore(listen, () => on, () => false);
export const useSoundUsed = () => useSyncExternalStore(listen, () => used, () => false);
