import type { Creature, Spot } from "@/lib/sea/hit";

/**
 * How the rest of the site touches the water without knowing about WebGL.
 * The stage registers itself; until it does (or under reduced motion) every
 * call is a no-op.
 */

type Api = {
  drop: (x: number, y: number, strength: number, radius?: number) => void;
  clear: (x: number, y: number, amount: number, radius?: number) => void;
};

let api: Api | null = null;

export const water = {
  register(next: Api | null) {
    api = next;
  },
  drop(x: number, y: number, strength: number, radius?: number) {
    api?.drop(x, y, strength, radius);
  },
  /** A ripple from the middle of an element: for hovers and presses. */
  rippleFrom(el: Element, strength = 0.09) {
    if (!api) return;
    const r = el.getBoundingClientRect();
    api.drop(r.left + r.width / 2, r.top + r.height / 2, strength);
    api.clear(r.left + r.width / 2, r.top + r.height / 2, 0.25, Math.max(r.width, r.height) * 0.6);
  },
};

/** A tap on an animal, and where it was on screen. */
export type Tap = Spot & { kind: Creature };

type Sea = {
  /** Every kind living on this page, in view or not. */
  residents: () => Creature[];
  /** The nearest of a kind on screen, and a way to keep an eye on it. */
  nearest: (kind: Creature) => (() => Spot | null) | null;
  /** The sea as it looks right now, without the page on top. */
  snap: () => Promise<HTMLCanvasElement>;
  /** Something about the page changed that the sea should look at again. */
  refresh: () => void;
};

let sea: Sea | null = null;
const ready = new Set<() => void>();
const taps = new Set<(t: Tap) => void>();

/** Who is in the water. There even under reduced motion; null without WebGL. */
export const life = {
  register(next: Sea | null) {
    sea = next;
    ready.forEach((f) => f());
  },
  get sea() {
    return sea;
  },
  /** For useSyncExternalStore: told when the sea comes or goes. */
  onReady(f: () => void) {
    ready.add(f);
    return () => void ready.delete(f);
  },
  tapped(t: Tap) {
    taps.forEach((f) => f(t));
  },
  onTap(f: (t: Tap) => void) {
    taps.add(f);
    return () => void taps.delete(f);
  },
};
