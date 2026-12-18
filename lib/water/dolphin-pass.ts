import { buildDolphin } from "@/lib/sea/dolphin-mesh";
import { SPINE, TILT, type Dolphin } from "@/lib/sea/dolphins";
import { STRIDE, type Spray } from "@/lib/sea/spray";
import { BODY_FRAG, BODY_VERT, SPRAY_FRAG, SPRAY_VERT } from "./dolphin-shaders";
import type { Frame } from "./engine";

/**
 * Draws the pod into three textures the water's RENDER pass picks up: the
 * part of each body under the surface, the part out of it, and the shadow on
 * the sand. All three are y-down, so they're sampled with css px / viewport,
 * like the fish.
 */

/** A box on screen, css px: x0, y0, x1, y1. */
export type Box = [number, number, number, number];
/** Where each layer was drawn, or null if nothing was. */
export type Seen = { under: Box | null; air: Box | null; shade: Box | null };
/** The shared multisampled canvas others can draw a layer of their own on. */
export type Layer = { texture(): WebGLTexture; begin(b: Box, css: [number, number]): void; end(tex: WebGLTexture): void };
export const NOWHERE: Box = [0, 0, 0, 0];
/** Something else at the surface, drawn into the same layers: its boxes, and how to draw it. */
export type Guest = { tilted: Box; shade: Box; draw(layer: 0 | 1 | 2): void };
const join = (a: Box | null, b: Box | null | undefined): Box | null =>
  !b ? a : !a ? [...b] : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

/** The box around some dolphins, their fins and flukes included. */
function around(pod: Dolphin[], at: (x: number, y: number, z: number) => [number, number]): Box {
  const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const d of pod) {
    const m = d.len * 0.3;
    for (let i = 0; i < SPINE * 3; i += 3) {
      const [x, y] = at(d.spine[i], d.spine[i + 1], d.spine[i + 2]);
      b[0] = Math.min(b[0], x - m);
      b[1] = Math.min(b[1], y - m);
      b[2] = Math.max(b[2], x + m);
      b[3] = Math.max(b[3], y + m);
    }
  }
  return b;
}
export type DolphinPass = NonNullable<ReturnType<typeof createDolphinPass>>;

type Program = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

export function createDolphinPass(
  gl: WebGL2RenderingContext,
  link: (vs: string, fs: string) => WebGLProgram | null,
  opts: { samples: number },
) {
  const p = link(BODY_VERT, BODY_FRAG);
  const q = link(SPRAY_VERT, SPRAY_FRAG);
  if (!p || !q) return null;
  const names = ["uSpine", "uPx", "uTilt", "uLen", "uRoll", "uPh", "uBeat", "uFlat", "uLayer", "uTime", "uDay", "uWater", "uLight"];
  const body: Program = { p, u: Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)])) };

  const spray: Program = {
    p: q,
    u: Object.fromEntries(["uPx", "uTilt", "uDpr", "uDay", "uWater", "uLight"].map((n) => [n, gl.getUniformLocation(q, n)])),
  };

  const mesh = buildDolphin();
  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const ibo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  [3, 3, 1].reduce((at, size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, 28, at * 4);
    return at + size;
  }, 0);
  const dropVao = gl.createVertexArray();
  const dropVbo = gl.createBuffer();
  let dropRoom = 0;
  gl.bindVertexArray(dropVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, dropVbo);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE * 4, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, STRIDE * 4, 24);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, STRIDE * 4, 12);
  gl.bindVertexArray(null);

  // One multisampled buffer drawn twice, resolved into a texture each time.
  const texture = () => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    return tex;
  };
  const under = texture();
  const air = texture();
  const shadow = texture();
  const guests: WebGLTexture[] = [];
  const drawFbo = gl.createFramebuffer()!;
  const colorBuf = gl.createRenderbuffer()!;
  const depthBuf = gl.createRenderbuffer()!;
  const outFbo = gl.createFramebuffer()!;
  const most = Math.min(opts.samples, gl.getParameter(gl.MAX_SAMPLES) as number);
  let w = 0;
  let h = 0;
  // Everything below touches only the box it needs: on a big screen, clearing
  // and resolving all of it would cost more than the dolphins do.
  let rect = [0, 0, 0, 0];
  const keepTo = (b: Box, css: [number, number], bw: number, bh: number) => {
    const kx = bw / css[0], ky = bh / css[1];
    const x0 = Math.max(Math.floor(b[0] * kx), 0), y0 = Math.max(Math.floor(b[1] * ky), 0);
    rect = [x0, y0, Math.max(Math.min(Math.ceil(b[2] * kx), bw), x0), Math.max(Math.min(Math.ceil(b[3] * ky), bh), y0)];
    gl.scissor(x0, y0, rect[2] - x0, rect[3] - y0);
  };

  const drawBodies = (pod: Dolphin[], layer: 0 | 1 | 2) => {
    gl.uniform1f(body.u.uLayer, layer);
    gl.uniform1f(body.u.uFlat, layer === 0 ? 1 : 0);
    for (const d of pod) {
      gl.uniform3fv(body.u.uSpine, d.spine);
      gl.uniform1f(body.u.uLen, d.len);
      gl.uniform1f(body.u.uRoll, d.roll);
      gl.uniform1f(body.u.uPh, d.ph);
      gl.uniform1f(body.u.uBeat, d.beat);
      gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
    }
  };
  const drawSpray = (s: Spray, f: Frame, css: [number, number]) => {
    const { u } = spray;
    gl.useProgram(spray.p);
    gl.bindVertexArray(dropVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, dropVbo);
    if (dropRoom !== s.data.byteLength) {
      dropRoom = s.data.byteLength;
      gl.bufferData(gl.ARRAY_BUFFER, dropRoom, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.data, 0, s.count * STRIDE);
    gl.uniform2f(u.uPx, css[0], css[1]);
    gl.uniform1f(u.uTilt, TILT);
    gl.uniform1f(u.uDpr, w / css[0]);
    gl.uniform1f(u.uDay, f.day);
    gl.uniform3f(u.uWater, f.water[0] / 255, f.water[1] / 255, f.water[2] / 255);
    gl.uniform3f(u.uLight, f.light[0] / 255, f.light[1] / 255, f.light[2] / 255);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, s.count);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
  const resolveTo = (tex: WebGLTexture) => {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawFbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, outFbo);
    gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const [a, b, c, d] = rect;
    gl.blitFramebuffer(a, b, c, d, a, b, c, d, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  };

  const layer: Layer = {
    texture() {
      const tex = texture();
      guests.push(tex);
      return tex;
    },
    begin(b, css) {
      gl.enable(gl.SCISSOR_TEST);
      gl.enable(gl.DEPTH_TEST);
      keepTo(b, css, w, h);
      gl.viewport(0, 0, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, drawFbo);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    end(tex) {
      resolveTo(tex);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.SCISSOR_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
  };

  return {
    layer,
    under,
    air,
    shadow,

    resize(nw: number, nh: number) {
      if (nw === w && nh === h) return;
      [w, h] = [nw, nh];
      // Past about 1440p the pixels are fine enough for fewer samples.
      const samples = w * h > 3.5e6 ? Math.min(most, 2) : most;
      for (const tex of [under, air, ...guests]) {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      gl.bindTexture(gl.TEXTURE_2D, shadow);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, Math.max(w >> 1, 1), Math.max(h >> 1, 1), 0, gl.RED, gl.UNSIGNED_BYTE, null);
      gl.bindRenderbuffer(gl.RENDERBUFFER, colorBuf);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthBuf);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, drawFbo);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colorBuf);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthBuf);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },

    /** Draws whoever is in view. Layers nobody is in are skipped. */
    draw(all: Dolphin[], drops: Spray | null, f: Frame, css: [number, number], guest: Guest | null = null): Seen {
      const pod = all.filter((d) => d.x > -d.len * 1.5 && d.x < css[0] + d.len * 1.5 && d.y > -d.len * 1.5 && d.y < css[1] + d.len * 2);
      const wet = drops && drops.count ? drops : null;
      const seen: Seen = { under: null, air: null, shade: null };
      if (!pod.length && !wet && !guest) return seen;
      const { u } = body;
      const takeBody = () => {
        gl.useProgram(body.p);
        gl.bindVertexArray(vao);
      };
      // A guest brings its own program: the dolphins' is put back after.
      const visit = (layer: 0 | 1 | 2) => {
        if (!guest) return;
        guest.draw(layer);
        takeBody();
      };
      takeBody();
      gl.uniform2f(u.uPx, css[0], css[1]);
      gl.uniform1f(u.uTilt, TILT);
      gl.uniform1f(u.uTime, f.time);
      gl.uniform1f(u.uDay, f.day);
      gl.uniform3f(u.uWater, f.water[0] / 255, f.water[1] / 255, f.water[2] / 255);
      gl.uniform3f(u.uLight, f.light[0] / 255, f.light[1] / 255, f.light[2] / 255);
      gl.clearColor(0, 0, 0, 0);

      const tilted = (x: number, y: number, z: number): [number, number] => [x, y - z * TILT];
      gl.enable(gl.SCISSOR_TEST);
      if (pod.length || guest) {
        seen.shade = join(pod.length ? around(pod, (x, y, z) => [x + 0.35 * Math.max(z + 80, 0), y + 0.55 * Math.max(z + 80, 0)]) : null, guest?.shade)!;
        keepTo(seen.shade, css, Math.max(w >> 1, 1), Math.max(h >> 1, 1));
        gl.bindFramebuffer(gl.FRAMEBUFFER, outFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shadow, 0);
        gl.viewport(0, 0, Math.max(w >> 1, 1), Math.max(h >> 1, 1));
        gl.clear(gl.COLOR_BUFFER_BIT);
        drawBodies(pod, 0);
        visit(0);
      }

      gl.enable(gl.DEPTH_TEST);
      gl.viewport(0, 0, w, h);
      if (pod.length || guest) {
        seen.under = join(pod.length ? around(pod, tilted) : null, guest?.tilted)!;
        keepTo(seen.under, css, w, h);
        gl.bindFramebuffer(gl.FRAMEBUFFER, drawFbo);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        drawBodies(pod, 1);
        visit(1);
        resolveTo(under);
      }

      // The fin stands a fifth of a body length above the spine.
      const out = pod.filter((d) => {
        for (let i = 2; i < SPINE * 3; i += 3) if (d.spine[i] > -d.len * 0.22) return true;
        return false;
      });
      if (out.length || wet || guest) {
        const b = (seen.air = join(out.length ? around(out, tilted) : null, guest?.tilted) ?? around([], tilted));
        if (wet)
          for (let i = 0; i < wet.count * STRIDE; i += STRIDE) {
            const x = wet.data[i], y = wet.data[i + 1] - wet.data[i + 2] * TILT;
            b[0] = Math.min(b[0], x - 16);
            b[1] = Math.min(b[1], y - 16);
            b[2] = Math.max(b[2], x + 16);
            b[3] = Math.max(b[3], y + 16);
          }
        keepTo(b, css, w, h);
        gl.bindFramebuffer(gl.FRAMEBUFFER, drawFbo);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        drawBodies(out, 2);
        visit(2);
        if (wet) drawSpray(wet, f, css);
        resolveTo(air);
      }
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.SCISSOR_TEST);
      gl.bindVertexArray(null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return seen;
    },

    dispose() {
      for (const t of [under, air, shadow, ...guests]) gl.deleteTexture(t);
      gl.deleteFramebuffer(drawFbo);
      gl.deleteFramebuffer(outFbo);
      gl.deleteRenderbuffer(colorBuf);
      gl.deleteRenderbuffer(depthBuf);
      gl.deleteBuffer(vbo);
      gl.deleteBuffer(ibo);
      gl.deleteBuffer(dropVbo);
      gl.deleteVertexArray(vao);
      gl.deleteVertexArray(dropVao);
      gl.deleteProgram(body.p);
      gl.deleteProgram(spray.p);
    },
  };
}
