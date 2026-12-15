/**
 * Building small 3D bodies on the fly: tubes, blobs and surfaces, written
 * into one list of lit triangles that the water engine draws in a single go.
 *
 * Each animal is built in its own space (100 units long, x and y on the sand,
 * z up), then placed with `place`. Colours are 0..1.
 */

/** position 3, normal 3, colour 3, shine, glow, skin 2. */
export const SOLID_STRIDE = 13;

export type Solid = {
  v: Float32Array;
  i: Uint32Array;
  nv: number;
  ni: number;
  /** Goes up each time it's built anew, so it's only sent to the card then. */
  made: number;
};
export type Ink = [number, number, number];
/** A colour, or one worked out from where on the body it is. */
export type Paint = Ink | ((u: number, v: number, up: number) => Ink);

/** Room to start with; it doubles whenever a bigger crowd needs more. */
export function createSolid(verts = 30000): Solid {
  return { v: new Float32Array(verts * SOLID_STRIDE), i: new Uint32Array(verts * 6), nv: 0, ni: 0, made: 0 };
}
export function clearSolid(s: Solid) {
  s.nv = 0;
  s.ni = 0;
  s.made++;
}

const TAU = Math.PI * 2;

/** Writes bodies into a Solid. `shine` and `glow` hold until changed. */
export function sculptor(s: Solid) {
  let ox = 0, oy = 0, k = 1, cs = 1, sn = 0;
  let shine = 0.3, glow = 0;

  const room = (verts: number, tris: number) => {
    while ((s.nv + verts) * SOLID_STRIDE > s.v.length) {
      const v = new Float32Array(s.v.length * 2);
      v.set(s.v);
      s.v = v;
    }
    while (s.ni + tris * 3 > s.i.length) {
      const i = new Uint32Array(s.i.length * 2);
      i.set(s.i);
      s.i = i;
    }
  };
  const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, c: Ink, u: number, v: number) => {
    const o = s.nv++ * SOLID_STRIDE, a = s.v;
    a[o] = ox + (x * cs - y * sn) * k;
    a[o + 1] = oy + (x * sn + y * cs) * k;
    a[o + 2] = z * k;
    a[o + 3] = nx * cs - ny * sn;
    a[o + 4] = nx * sn + ny * cs;
    a[o + 5] = nz;
    a[o + 6] = c[0];
    a[o + 7] = c[1];
    a[o + 8] = c[2];
    a[o + 9] = shine;
    a[o + 10] = glow;
    a[o + 11] = u;
    a[o + 12] = v;
  };
  /** Join a (rows + 1) x (cols + 1) block of points into triangles. */
  const weave = (base: number, rows: number, cols: number) => {
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const a = base + i * (cols + 1) + j, b = a + cols + 1;
        s.i[s.ni++] = a;
        s.i[s.ni++] = b;
        s.i[s.ni++] = a + 1;
        s.i[s.ni++] = a + 1;
        s.i[s.ni++] = b;
        s.i[s.ni++] = b + 1;
      }
  };
  const ink = (p: Paint, u: number, v: number, up: number) => (typeof p === "function" ? p(u, v, up) : p);

  return {
    /** Where the next bodies go: a point on the sand, px per unit, and a turn. */
    place(x: number, y: number, scale: number, turn: number) {
      ox = x;
      oy = y;
      k = scale;
      cs = Math.cos(turn);
      sn = Math.sin(turn);
    },
    finish(nextShine: number, nextGlow = 0) {
      shine = nextShine;
      glow = nextGlow;
    },

    /** A limb along x,y,z points, each with its own thickness, closed at both ends. */
    tube(pts: number[], radii: number[], paint: Paint, sides = 8) {
      const n = radii.length;
      if (n < 2) return;
      room((n + 2) * (sides + 1), (n + 1) * sides * 2);
      const base = s.nv;
      let nx = 0, ny = 0, nz = 0, long = 0;
      for (let row = -1; row <= n; row++) {
        const i = Math.min(Math.max(row, 0), n - 1);
        const a = Math.max(i - 1, 0) * 3, b = Math.min(i + 1, n - 1) * 3;
        let tx = pts[b] - pts[a], ty = pts[b + 1] - pts[a + 1], tz = pts[b + 2] - pts[a + 2];
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl;
        ty /= tl;
        tz /= tl;
        if (row === -1) {
          // Any direction across the limb will do to start; then carry it along.
          if (Math.abs(tz) < 0.8) [nx, ny, nz] = [-tx * tz, -ty * tz, 1 - tz * tz];
          else [nx, ny, nz] = [1 - tx * tx, -ty * tx, -tz * tx];
        } else {
          const d = nx * tx + ny * ty + nz * tz;
          nx -= tx * d;
          ny -= ty * d;
          nz -= tz * d;
        }
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl;
        ny /= nl;
        nz /= nl;
        const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
        const end = row === -1 ? -1 : row === n ? 1 : 0;
        const r = end ? 0 : radii[i];
        // Thinning limbs face a little forward.
        const thin = end ? end * 4 : (radii[Math.max(i - 1, 0)] - radii[Math.min(i + 1, n - 1)]) / tl;
        const nn = Math.hypot(1, thin);
        if (row > 0 && row < n) long += Math.hypot(pts[i * 3] - pts[i * 3 - 3], pts[i * 3 + 1] - pts[i * 3 - 2], pts[i * 3 + 2] - pts[i * 3 - 1]);
        const u = i / (n - 1);
        for (let j = 0; j <= sides; j++) {
          const h = (j / sides) * TAU, c = Math.cos(h), q = Math.sin(h);
          const dx = nx * c + bx * q, dy = ny * c + by * q, dz = nz * c + bz * q;
          put(pts[i * 3] + dx * r, pts[i * 3 + 1] + dy * r, pts[i * 3 + 2] + dz * r, (dx + tx * thin) / nn, (dy + ty * thin) / nn, (dz + tz * thin) / nn, ink(paint, u, j / sides, dz), long, (j / sides) * radii[i] * 6);
        }
      }
      weave(base, n + 1, sides);
    },

    /** An egg: centre, three radii, turned about z by `turn`. */
    blob(x: number, y: number, z: number, rx: number, ry: number, rz: number, paint: Paint, turn = 0, rings = 8, sides = 12) {
      room((rings + 1) * (sides + 1), rings * sides * 2);
      const base = s.nv, c = Math.cos(turn), q = Math.sin(turn);
      for (let i = 0; i <= rings; i++) {
        const p = (i / rings) * Math.PI, sp = Math.sin(p), cp = Math.cos(p);
        for (let j = 0; j <= sides; j++) {
          const h = (j / sides) * TAU, ux = sp * Math.cos(h), uy = sp * Math.sin(h);
          let nx = ux / rx, ny = uy / ry, nz = cp / rz;
          const nl = Math.hypot(nx, ny, nz) || 1;
          nx /= nl;
          ny /= nl;
          nz /= nl;
          const px = ux * rx, py = uy * ry;
          put(x + px * c - py * q, y + px * q + py * c, z + cp * rz, nx * c - ny * q, nx * q + ny * c, nz, ink(paint, ux, uy, cp), px, py + cp * rz);
        }
      }
      weave(base, rings, sides);
    },

    /** Any surface: (u, v) in 0..1 to a point. Normals are worked out from it. */
    sheet(nu: number, nv: number, at: (u: number, v: number) => Ink, paint: Paint, wraps = false) {
      room((nu + 1) * (nv + 1), nu * nv * 2);
      const base = s.nv, pts: Ink[] = [];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pts.push(at(i / nu, j / nv));
      const p = (i: number, j: number) => pts[i * (nv + 1) + j];
      for (let i = 0; i <= nu; i++)
        for (let j = 0; j <= nv; j++) {
          const a = p(Math.max(i - 1, 0), j), b = p(Math.min(i + 1, nu), j);
          const c = wraps && j === 0 ? p(i, nv - 1) : p(i, Math.max(j - 1, 0)), d = wraps && j === nv ? p(i, 1) : p(i, Math.min(j + 1, nv));
          const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2], bx = d[0] - c[0], by = d[1] - c[1], bz = d[2] - c[2];
          let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
          const l = Math.hypot(nx, ny, nz);
          if (l < 1e-6) [nx, ny, nz] = [0, 0, 1];
          else [nx, ny, nz] = [nx / l, ny / l, nz / l];
          const q = p(i, j);
          put(q[0], q[1], q[2], nx, ny, nz, ink(paint, i / nu, j / nv, nz), q[0], q[1] + q[2]);
        }
      weave(base, nu, nv);
    },
  };
}
export type Sculptor = ReturnType<typeof sculptor>;
