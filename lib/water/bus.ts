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
