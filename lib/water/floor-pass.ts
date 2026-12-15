import { TILT } from "@/lib/sea/dolphins";
import { SOLID_STRIDE, type Solid } from "@/lib/sea/solid";
import type { Box, Layer } from "./dolphin-pass";
import type { Frame } from "./engine";
import type { Shoal } from "@/lib/sea/swimmers";
import type { SwimmerPass } from "./swimmer-pass";

/**
 * Draws the seabed's residents (a Solid, in floor space) into one texture:
 * first their shadows on the sand, then the bodies, lit by the same sun and
 * seen from the same angle as the dolphins. Those who swim over them share it.
 */

const VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;
layout(location = 3) in vec2 aFinish;  // shine, glow
layout(location = 4) in vec2 aSkin;
uniform vec2 uPx;
uniform float uTop;     // floor y at the top of the screen
uniform float uTilt;
uniform vec4 uShade;    // light's slant on the sand, depth, 1 for a shadow
out vec3 vNormal;
out vec3 vColor;
out vec2 vFinish;
out vec2 vSkin;
out float vHigh;
void main(){
  vec3 p = vec3(aPos.x, aPos.y - uTop, aPos.z);
  vNormal = aNormal;
  vColor = aColor;
  vFinish = aFinish;
  vSkin = aSkin;
  vHigh = aPos.z;
  // Shadows soften with height, up to a point.
  vec2 slant = vec2(0.35, 0.55) * p.z + (uShade.xy - vec2(0.35, 0.55)) * min(p.z, 28.0);
  vec2 screen = uShade.w > 0.5 ? p.xy + slant : vec2(p.x, p.y - p.z * uTilt);
  float depth = uShade.w > 0.5 ? uShade.z : clamp(-dot(p, normalize(vec3(0.0, uTilt, 1.0))) / 8000.0, -0.99, 0.5);
  gl_Position = vec4(screen / uPx * 2.0 - 1.0, depth, 1.0);
}`;

/** Needs uTilt, uLight and vHigh. */
export const LIT = /* glsl */ `
float hash(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// Everyone near the sand is lit the same way, whoever draws them.
vec3 lit(vec3 color, vec3 N, vec2 skin, vec2 finish, float night){
  vec3 V = normalize(vec3(0.0, uTilt, 1.0));
  vec3 L = normalize(vec3(-0.3, -0.45, 0.85));
  if (dot(N, V) < 0.0) N = -N;
  // Skin is never perfectly smooth, or one flat colour.
  float grain = noise(skin * 0.55) * 0.6 + noise(skin * 1.7) * 0.4 - 0.5;
  N = normalize(N + vec3(grain, -grain, 0.0) * 0.22);
  vec3 base = color * (1.0 + grain * 0.34);
  // Open water above, warm sand below, and the sun.
  float sun = max(dot(N, L), 0.0);
  vec3 ambient = mix(vec3(0.36, 0.32, 0.3), vec3(0.62, 0.68, 0.7), N.z * 0.5 + 0.5);
  // Light scattered in the water fills what faces us, or anyone standing
  // upright would be in shadow.
  float fill = max(dot(N, V), 0.0);
  vec3 col = base * (ambient + sun * 0.72 + fill * 0.34);
  // Darker where it meets the sand.
  col *= mix(0.66, 1.0, smoothstep(0.0, 9.0, vHigh));
  vec3 H = normalize(L + V);
  float spec = max(dot(N, H), 0.0);
  col += uLight * finish.x * (pow(spec, 60.0) * 0.55 + pow(spec, 14.0) * 0.12);
  col += base * finish.y * night * 1.6;
  return col;
}`;

const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vColor;
in vec2 vFinish;
in vec2 vSkin;
in float vHigh;
uniform vec4 uShade;
uniform float uShadeAlpha;
uniform float uTilt;
uniform float uDay;
uniform vec3 uLight;
out vec4 o;
${LIT}
void main(){
  if (uShade.w > 0.5) { o = vec4(vec3(0.0, 0.05, 0.08) * uShadeAlpha, uShadeAlpha); return; }
  o = vec4(min(lit(vColor, normalize(vNormal), vSkin, vFinish, smoothstep(0.55, 1.0, uDay)), 1.0), 1.0);
}`;

export function createFloorPass(gl: WebGL2RenderingContext, link: (vs: string, fs: string) => WebGLProgram | null, layer: Layer) {
  const p = link(VERT, FRAG);
  if (!p) return null;
  const u = Object.fromEntries(["uPx", "uTop", "uTilt", "uShade", "uShadeAlpha", "uDay", "uLight"].map((n) => [n, gl.getUniformLocation(p, n)]));
  // Three sets of buffers, used in turn: writing to one the card is still
  // drawing from would make everything wait for it.
  const sets = [0, 1, 2].map(() => {
    const vao = gl.createVertexArray(), vbo = gl.createBuffer(), ibo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    [3, 3, 3, 2, 2].reduce((at, size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, SOLID_STRIDE * 4, at * 4);
      return at + size;
    }, 0);
    return { vao, vbo, ibo, room: 0 };
  });
  gl.bindVertexArray(null);
  let turn = 0, sent = -1;
  // Where they all are, in floor space.
  let around: Box = [Infinity, Infinity, -Infinity, -Infinity];
  const send = (s: Solid) => {
    sent = s.made;
    const set = sets[(turn = (turn + 1) % sets.length)];
    gl.bindVertexArray(set.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, set.vbo);
    if (set.room !== s.v.byteLength) {
      set.room = s.v.byteLength;
      gl.bufferData(gl.ARRAY_BUFFER, s.v.byteLength, gl.DYNAMIC_DRAW);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, s.i.byteLength, gl.DYNAMIC_DRAW);
    }
    // (A length of 0 would mean all of it.)
    if (s.ni) {
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.v, 0, s.nv * SOLID_STRIDE);
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, s.i, 0, s.ni);
    }
    const b: Box = (around = [Infinity, Infinity, -Infinity, -Infinity]);
    for (let i = 0; i < s.nv; i++) {
      const o = i * SOLID_STRIDE, x = s.v[o], y = s.v[o + 1], z = s.v[o + 2];
      b[0] = Math.min(b[0], x - 4);
      b[1] = Math.min(b[1], y - z * TILT - 4);
      b[2] = Math.max(b[2], x + z * 0.6 + 4);
      b[3] = Math.max(b[3], y + z * 0.8 + 4);
    }
  };
  const tex = layer.texture();

  return {
    tex,
    /** Returns the box drawn into, or null when the sand is bare. */
    draw(s: Solid, top: number, f: Frame, css: [number, number], swimmers: SwimmerPass | null, shoal: Shoal | null): Box | null {
      const over = swimmers && shoal?.count ? shoal : null;
      if (!s.ni && !over) return null;
      if (sent !== s.made) send(s);
      const c = over?.box ?? [Infinity, Infinity, -Infinity, -Infinity];
      const b: Box = [Math.min(around[0], c[0]), Math.min(around[1] - top, c[1]), Math.max(around[2], c[2]), Math.max(around[3] - top, c[3])];
      const { vao } = sets[turn];
      if (over) swimmers!.ready(over, f, css);
      gl.useProgram(p);
      gl.bindVertexArray(vao);
      gl.uniform2f(u.uPx, css[0], css[1]);
      gl.uniform1f(u.uTop, top);
      gl.uniform1f(u.uTilt, TILT);
      gl.uniform1f(u.uDay, f.day);
      gl.uniform3f(u.uLight, f.light[0] / 255, f.light[1] / 255, f.light[2] / 255);

      layer.begin(b, css);
      // Shadows, from a few points of the sun: sharp at the feet, soft higher
      // up. Each pass sits just nearer than the last, so none darkens twice.
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const night = Math.max(0, (f.day - 0.55) / 0.45);
      const alpha = 0.2 * (1 - night * 0.5);
      gl.uniform1f(u.uShadeAlpha, alpha);
      [[0.11, 0.06], [-0.11, 0.06], [0, -0.12]].forEach(([dx, dy], i) => {
        const shade: [number, number, number, number] = [0.35 + dx, 0.55 + dy, 0.95 - i * 0.02, 1];
        gl.useProgram(p);
        gl.bindVertexArray(vao);
        gl.uniform4fv(u.uShade, shade);
        gl.drawElements(gl.TRIANGLES, s.ni, gl.UNSIGNED_SHORT, 0);
        if (over) swimmers!.shadow(over, shade, alpha);
      });
      gl.disable(gl.BLEND);
      gl.useProgram(p);
      gl.bindVertexArray(vao);
      gl.uniform4f(u.uShade, 0, 0, 0, 0);
      gl.drawElements(gl.TRIANGLES, s.ni, gl.UNSIGNED_SHORT, 0);
      if (over) swimmers!.bodies(over, night > 0);
      layer.end(tex);
      gl.bindVertexArray(null);
      return b;
    },
    dispose() {
      for (const set of sets) {
        gl.deleteBuffer(set.vbo);
        gl.deleteBuffer(set.ibo);
        gl.deleteVertexArray(set.vao);
      }
      gl.deleteProgram(p);
    },
  };
}
