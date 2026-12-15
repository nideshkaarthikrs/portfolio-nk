/**
 * A bottlenose dolphin, shaped from its proportions. Built once, at rest and
 * straight; the shader bends it along the spine.
 *
 * Units are body lengths. `s` runs along the body from 0 (nose) to 1 (the
 * notch between the flukes), `side` to its right, `up` toward its back.
 * Seven floats per vertex: s, side, up, normal (ns, nside, nup), part
 * (0 body, 1 dorsal fin, 2 flippers, 3 flukes).
 */

type V3 = [number, number, number];

// The outline, station by station. The step from .085 to .115 is where the
// beak meets the forehead: it makes a dolphin a dolphin.
const S = [0, 0.015, 0.05, 0.085, 0.115, 0.18, 0.26, 0.38, 0.5, 0.62, 0.74, 0.84, 0.92, 0.97, 1];
const WIDTH = [0, 0.016, 0.025, 0.032, 0.05, 0.066, 0.082, 0.09, 0.084, 0.066, 0.044, 0.026, 0.014, 0.009, 0.005];
const TOP = [0, 0.011, 0.018, 0.026, 0.056, 0.074, 0.088, 0.094, 0.088, 0.072, 0.052, 0.036, 0.024, 0.014, 0.006];
const BOTTOM = [0, 0.015, 0.023, 0.028, 0.04, 0.058, 0.08, 0.094, 0.086, 0.066, 0.044, 0.03, 0.022, 0.014, 0.006];

/** Smooth through the stations without overshooting them (monotone cubic). */
function through(ys: number[]) {
  const n = S.length;
  const slope = ys.slice(1).map((y, i) => (y - ys[i]) / (S[i + 1] - S[i]));
  const m = ys.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const a = slope[i - 1], b = slope[i];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (s: number) => {
    let i = 0;
    while (i < n - 2 && s > S[i + 1]) i++;
    const h = S[i + 1] - S[i], t = (s - S[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: V3): V3 => {
  const d = Math.hypot(...v) || 1;
  return [v[0] / d, v[1] / d, v[2] / d];
};

type Surface = (u: number, v: number) => V3;

/** The way a surface faces at (u, v), measured just inside its edges. */
function facing(f: Surface, u: number, v: number): V3 {
  const e = 0.002;
  const uu = Math.min(Math.max(u, 0.01), 0.99), vv = Math.min(Math.max(v, 0.01), 0.99);
  const a = f(uu - e, vv), b = f(uu + e, vv), c = f(uu, vv - e), d = f(uu, vv + e);
  return unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]]));
}

export function buildDolphin(rings = 56, sides = 24): { vertices: Float32Array; indices: Uint16Array } {
  const verts: number[] = [];
  const index: number[] = [];

  const grid = (nu: number, nv: number, at: (u: number, v: number) => { p: V3; n: V3 }, part: number) => {
    const base = verts.length / 7;
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const { p, n } = at(i / nu, j / nv);
        verts.push(...p, ...n, part);
      }
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const a = base + i * (nv + 1) + j, b = a + nv + 1;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
  };

  // ---- body ---------------------------------------------------------------
  const w = through(WIDTH), top = through(TOP), bottom = through(BOTTOM);
  // Rings crowd toward the head, where the shape changes fastest.
  const station = (u: number) => Math.pow(u, 1.45);
  const ringAt = (s: number, th: number): V3 => {
    const c = Math.cos(th);
    return [s, w(s) * Math.sin(th), (c > 0 ? top(s) : bottom(s)) * c];
  };
  grid(
    rings,
    sides,
    (u, v) => {
      const s = station(u), th = v * Math.PI * 2;
      const q = Math.min(Math.max(s, 0.004), 0.996), e = 0.0015;
      const a = ringAt(q - e, th), b = ringAt(q + e, th), c = ringAt(q, th - e), d = ringAt(q, th + e);
      let n = unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]]));
      if (n[1] * Math.sin(th) + n[2] * Math.cos(th) < 0) n = [-n[0], -n[1], -n[2]];
      return { p: ringAt(s, th), n };
    },
    0,
  );

  // ---- fins: a front and a back edge, filled in with a thin aerofoil ------
  const fin = (part: number, front: (v: number) => V3, back: (v: number) => V3, axis: V3, thick: number, nu = 10, nv = 10) => {
    for (const face of [1, -1]) {
      const f: Surface = (u, v) => {
        const a = front(v), b = back(v);
        // Points bunch at the rounded front edge.
        const c = u * u;
        const t = face * thick * (1 - 0.75 * v) * (1.6 * Math.sqrt(c) * (1 - c) + 0.02 * (1 - c)) * (1 - v ** 8);
        return [mix(a[0], b[0], c) + axis[0] * t, mix(a[1], b[1], c) + axis[1] * t, mix(a[2], b[2], c) + axis[2] * t];
      };
      grid(
        nu,
        nv,
        (u, v) => {
          let n = facing(f, u, v);
          if ((n[0] * axis[0] + n[1] * axis[1] + n[2] * axis[2]) * face < 0) n = [-n[0], -n[1], -n[2]];
          return { p: f(u, v), n };
        },
        part,
      );
    }
  };

  // Dorsal: leans back and hooks over.
  fin(
    1,
    (v) => [0.455 + 0.17 * Math.pow(v, 1.55), 0, mix(0.06, 0.193, v)],
    (v) => [0.6 - 0.034 * Math.sin(Math.PI * v) + 0.027 * v, 0, mix(0.06, 0.193, v)],
    [0, 1, 0],
    0.014,
  );

  for (const k of [1, -1]) {
    // Flippers: low on the flank, swept back and down.
    const reach: V3 = [0.1, 0.1 * k, -0.058];
    const root: V3 = [0.235, 0.058 * k, -0.04];
    const along = (v: number, s: number): V3 => [root[0] + s + reach[0] * v, root[1] + reach[1] * v, root[2] + reach[2] * v];
    fin(
      2,
      (v) => along(v, -0.018 * Math.sin(Math.PI * v * 0.9)),
      (v) => along(v, 0.068 * Math.sqrt(Math.max(1 - v ** 2.2, 0)) + 0.004 * v),
      unit([0, 0.058 * k, 0.1]),
      0.012,
      10,
      9,
    );
    // Flukes: flat and wide, with a notch in the middle.
    fin(
      3,
      (v) => [0.925 + 0.1 * Math.pow(v, 1.35), 0.12 * k * v, 0],
      (v) => [0.996 + 0.03 * v + 0.014 * Math.sin(Math.PI * Math.pow(v, 0.7)), 0.12 * k * v, 0],
      [0, 0, 1],
      0.012,
    );
  }

  return { vertices: new Float32Array(verts), indices: new Uint16Array(index) };
}
