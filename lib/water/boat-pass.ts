import { buildBoat, type BoatPose } from "@/lib/sea/boat";
import { TILT } from "@/lib/sea/dolphins";
import { SOLID_STRIDE } from "@/lib/sea/solid";
import type { Box, Guest } from "./dolphin-pass";
import type { Frame } from "./engine";

/**
 * Flavoland's ship, drawn into the dolphins' layers: its hull under the water,
 * the rest of it out in the air, and its shadow on the sand.
 */

const VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;
layout(location = 3) in vec2 aFinish;
layout(location = 4) in vec2 aSkin;
uniform vec4 uPose;    // x, y, turn, px per unit
uniform vec3 uRide;    // bob, roll, pitch
uniform vec2 uPx;
uniform float uTilt;
uniform float uLayer;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vColor;
out vec2 vFinish;
out vec2 vSkin;
vec3 turned(vec3 p){
  float cr = cos(uRide.y), sr = sin(uRide.y), cp = cos(uRide.z), sp = sin(uRide.z), ct = cos(uPose.z), st = sin(uPose.z);
  p = vec3(p.x, p.y * cr - p.z * sr, p.y * sr + p.z * cr);
  p = vec3(p.x * cp - p.z * sp, p.y, p.x * sp + p.z * cp);
  return vec3(p.x * ct - p.y * st, p.x * st + p.y * ct, p.z);
}
void main(){
  vec3 p = turned(aPos) * uPose.w + vec3(uPose.xy, uRide.x);
  vWorld = p;
  vNormal = turned(aNormal);
  vColor = aColor;
  vFinish = aFinish;
  vSkin = aSkin;
  vec2 screen = uLayer < 0.5 ? p.xy + vec2(0.35, 0.55) * max(p.z + 80.0, 0.0) : vec2(p.x, p.y - p.z * uTilt);
  float depth = dot(p, normalize(vec3(0.0, uTilt, 1.0)));
  gl_Position = vec4(screen / uPx * 2.0 - 1.0, uLayer < 0.5 ? 0.0 : clamp(-depth / 8000.0, -0.99, 0.99), 1.0);
}`;

const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vColor;
in vec2 vFinish;
in vec2 vSkin;
uniform float uLayer;  // 0 shadow, 1 under the water, 2 out of it
uniform float uTilt;
uniform float uTime;
uniform float uDay;
uniform float uWarm;
uniform vec3 uWater;
uniform vec3 uLight;
out vec4 o;
float hash(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main(){
  if (uLayer < 0.5) { o = vec4(1.0); return; }
  float line = sin(vWorld.x * 0.11 + uTime * 3.1) * 0.6 + sin(vWorld.y * 0.17 - uTime * 2.3) * 0.4;
  if (uLayer < 1.5 ? vWorld.z > line + 4.0 : vWorld.z < line) discard;
  vec3 V = normalize(vec3(0.0, uTilt, 1.0));
  vec3 L = normalize(vec3(-0.3, -0.45, 0.85));
  vec3 N = normalize(vNormal);
  if (dot(N, V) < 0.0) N = -N;
  // Painted wood: never one flat colour.
  float grain = noise(vSkin * vec2(0.25, 2.2)) * 0.6 + noise(vSkin * 1.3) * 0.4 - 0.5;
  vec3 base = vColor * (1.0 + grain * 0.22);
  float sun = dot(N, L);
  if (uLayer < 1.5) {
    float lit = 0.5 + 0.7 * pow(sun * 0.5 + 0.5, 1.4);
    o = vec4(min(mix(base * lit, uWater, clamp(-vWorld.z / 14.0, 0.0, 1.0) * 0.55), 1.0), 1.0);
    return;
  }
  // Out in the air: the same sky and sun as the dolphins' backs.
  float night = smoothstep(0.4, 1.0, uDay);
  float bright = mix(1.0, 0.55, night);
  vec3 sky = mix(vec3(0.82, 0.92, 1.0), uLight * 0.55 + uWater * 1.5, night) * bright;
  vec3 beam = mix(mix(uLight, vec3(1.0, 0.72, 0.5), uWarm), vec3(0.62, 0.85, 0.92), night);
  vec3 ambient = mix(uWater * 0.75, sky, N.z * 0.5 + 0.5);
  vec3 col = base * (ambient * 0.75 + beam * max(sun * 0.85 + 0.15, 0.0) * 0.7 * bright);
  vec3 H = normalize(L + V);
  col += beam * vFinish.x * pow(max(dot(N, H), 0.0), 40.0) * 0.35;
  // Wet and darker where the sea laps at it.
  col *= mix(0.7, 1.0, smoothstep(line, line + 2.5, vWorld.z));
  o = vec4(col, 1.0);
}`;

export function createBoatPass(gl: WebGL2RenderingContext, link: (vs: string, fs: string) => WebGLProgram | null) {
  const p = link(VERT, FRAG);
  if (!p) return null;
  const u = Object.fromEntries(["uPose", "uRide", "uPx", "uTilt", "uLayer", "uTime", "uDay", "uWarm", "uWater", "uLight"].map((n) => [n, gl.getUniformLocation(p, n)]));
  const s = buildBoat();
  const vao = gl.createVertexArray(), vbo = gl.createBuffer(), ibo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, s.v.subarray(0, s.nv * SOLID_STRIDE), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, s.i.subarray(0, s.ni), gl.STATIC_DRAW);
  [3, 3, 3, 2, 2].reduce((at, size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, SOLID_STRIDE * 4, at * 4);
    return at + size;
  }, 0);
  gl.bindVertexArray(null);

  return {
    /** The boat as a guest in the dolphins' layers, for this frame. */
    guest(b: BoatPose, f: Frame, css: [number, number]): Guest {
      // Room for the whole hull however it's turned, its cargo, and the swell.
      const r = b.len * 0.56, up = b.len * 0.3 * TILT, down = b.len * 0.12 * TILT + 2;
      const tilted: Box = [b.x - r, b.y - r - up, b.x + r, b.y + r + down];
      const shade: Box = [b.x - r + 24, b.y - r + 38, b.x + r + 36, b.y + r + 56];
      return {
        tilted,
        shade,
        draw(layer) {
          gl.useProgram(p);
          gl.bindVertexArray(vao);
          gl.uniform4f(u.uPose, b.x, b.y, b.turn, b.len / 100);
          gl.uniform3f(u.uRide, b.bob, b.roll, b.pitch);
          gl.uniform2f(u.uPx, css[0], css[1]);
          gl.uniform1f(u.uTilt, TILT);
          gl.uniform1f(u.uLayer, layer);
          gl.uniform1f(u.uTime, f.time);
          gl.uniform1f(u.uDay, f.day);
          gl.uniform1f(u.uWarm, f.warm);
          gl.uniform3f(u.uWater, f.water[0] / 255, f.water[1] / 255, f.water[2] / 255);
          gl.uniform3f(u.uLight, f.light[0] / 255, f.light[1] / 255, f.light[2] / 255);
          gl.drawElements(gl.TRIANGLES, s.ni, gl.UNSIGNED_INT, 0);
        },
      };
    },
    dispose() {
      gl.deleteBuffer(vbo);
      gl.deleteBuffer(ibo);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(p);
    },
  };
}
