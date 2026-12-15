import { TILT } from "@/lib/sea/dolphins";
import { buildSwimmer, KINDS, SWIMMER_STRIDE } from "@/lib/sea/swimmer-mesh";
import type { Kind } from "@/lib/sea/swim";
import { INSTANCE, type Shoal } from "@/lib/sea/swimmers";
import type { Frame } from "./engine";
import { LIT } from "./floor-pass";

/**
 * Draws the swimmers on the same layer as the seabed's residents: each body
 * sent to the card once, then bent along its spine there, so a whole school
 * costs no more than a few draws.
 */

/** How each kind moves: sideways beat (how far, how tight), lean toward us, trailing down. */
const GAIT: Record<Kind, [number, number, number, number]> = {
  shark: [0.034, 4.4, 0.22, 0],
  ray: [0.004, 3, 0, 0],
  turtle: [0, 0, 0, 0],
  parrot: [0.03, 4, 0.55, 0],
  lion: [0.012, 3.4, 0.3, 0],
  puffer: [0.02, 4, 0.2, 0],
  angel: [0.024, 3.6, 0.78, 0],
  butterfly: [0.028, 3.6, 0.82, 0],
  tang: [0.042, 4.2, 0.6, 0],
  yellowtang: [0.04, 4.2, 0.7, 0],
  clown: [0.05, 4.4, 0.55, 0],
  anthias: [0.05, 4.2, 0.6, 0],
  jelly: [0.02, 4, 0, 0.42],
};

const VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aPos;     // back from the nose, side, up (body lengths); part
layout(location = 1) in vec4 aNormal;  // and shine
layout(location = 2) in vec4 aColor;   // and glow
layout(location = 3) in vec4 aHinge;
layout(location = 4) in vec4 iA;       // six points along the spine, px
layout(location = 5) in vec4 iB;
layout(location = 6) in vec4 iC;
layout(location = 7) in vec4 iPose;    // height, length, phase, mood
layout(location = 8) in vec4 iLook;    // hue turn, shown, seed
uniform vec2 uPx;
uniform float uTilt;
uniform vec4 uGait;
uniform float uPuff;    // 1 for the one that fills with water
uniform float uNibble;  // 1 for those that tip down to feed
uniform vec4 uShade;    // light's slant on the sand, depth, 1 for a shadow
out vec3 vNormal;
out vec3 vColor;
out vec2 vFinish;
out vec2 vSkin;
out float vHigh;
out float vShown;

vec2 spineAt(float s){
  vec2 P[6] = vec2[6](iA.xy, iA.zw, iB.xy, iB.zw, iC.xy, iC.zw);
  float x = s * 5.0;
  int i = int(clamp(floor(x), 0.0, 4.0));
  float t = clamp(x - float(i), 0.0, 1.0);
  vec2 a = P[max(i - 1, 0)], b = P[i], c = P[i + 1], d = P[min(i + 2, 5)];
  vec2 p = 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t + (3.0 * b - a - 3.0 * c + d) * t * t * t);
  // Noses and tails reach a little past the ends.
  return p + (P[1] - P[0]) * min(x, 0.0) + (P[5] - P[4]) * max(x - 5.0, 0.0);
}
mat2 turn(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

void main(){
  vec3 p = aPos.xyz, n = aNormal.xyz;
  float part = aPos.w, ph = iPose.z, mood = iPose.w, side = sign(aHinge.y + 1e-6);

  if (part < 0.5) {
  } else if (part < 1.5) {                       // a small fin, fanning
    mat2 r = turn(side * (0.28 * sin(ph * 0.9 + iLook.z + side) - 0.1));
    p.yz = aHinge.yz + r * (p.yz - aHinge.yz);
    n.yz = r * n.yz;
  } else if (part < 2.5) {                       // a turtle's oar: down and back, up and forward
    float out1 = abs(p.y - aHinge.y);
    mat2 r = turn(side * 0.75 * sin(ph - out1 * 2.2));
    p.yz = aHinge.yz + r * (p.yz - aHinge.yz);
    n.yz = r * n.yz;
    mat2 q = turn(-side * 0.38 * cos(ph - 0.5));
    p.xy = aHinge.xy + q * (p.xy - aHinge.xy);
    n.xy = q * n.xy;
  } else if (part < 3.5) {                       // and the paddles it steers with
    mat2 q = turn(side * (0.1 + 0.16 * sin(ph + 1.0)));
    p.xy = aHinge.xy + q * (p.xy - aHinge.xy);
    n.xy = q * n.xy;
  } else if (part < 4.5) {                       // a ray's wings: a wave from shoulder to tip
    float w = abs(p.y) / 0.55, beat = ph - w * 1.7;
    float slope = 0.3 * (2.0 * w * sin(beat) - 1.7 * w * w * cos(beat)) / 0.55 * sign(p.y);
    p.z += 0.3 * w * w * sin(beat) + 0.05 * w * w;
    p.y *= 1.0 - 0.1 * w * abs(sin(beat));
    n = normalize(vec3(n.x, n.y - slope * n.z, n.z));
  } else if (part < 5.5) {                       // a lionfish's plumes: folded back, or flung wide
    vec3 d = p - aHinge.xyz;
    float far = length(d);
    float fold = 0.55 * (1.0 - mood) + 0.07 * sin(ph * 0.8 + aHinge.x * 30.0 + far * 6.0);
    if (abs(aHinge.y) > 0.01) {
      mat2 q = turn(-side * fold);
      d.xy = q * d.xy;
      n.xy = q * n.xy;
    } else {
      mat2 q = turn(-fold * 0.8);
      d.xz = q * d.xz;
      n.xz = q * n.xz;
    }
    p = aHinge.xyz + d * (0.92 + 0.14 * mood);
  } else if (part < 6.5) {                       // a bell, squeezing
    float rim = smoothstep(0.0, 0.28, p.x), beat = sin(ph);
    p.yz *= 1.0 + (0.02 - 0.17 * beat) * rim;
    p.x += 0.05 * beat * rim;
  } else if (part < 7.5) {                       // and what trails after it
    float u = max(p.x - aHinge.x, 0.0);
    p.yz *= 1.0 - 0.15 * sin(ph - u * 2.0) * (1.0 - u);
    p.y += 0.055 * u * sin(ph * 0.9 - u * 7.0 + aHinge.y) * 1.6;
    p.z += 0.055 * u * cos(ph * 0.75 - u * 6.0 + aHinge.y * 1.7) * 1.6;
  } else {                                       // prickles, standing up as it fills
    p = mix(aHinge.xyz, p, 0.1 + 0.9 * mood);
  }
  if (uPuff > 0.5) {
    float q = (part > 0.5 && part < 1.5 ? aHinge.x : p.x) - 0.42;
    float full = mood * exp(-q * q * 9.0);
    vec2 c = part > 0.5 && part < 1.5 ? aHinge.yz * full : p.yz * full;
    p.yz += c;
  }

  float s = p.x, len = iPose.y;
  vec2 back = normalize(spineAt(s + 0.05) - spineAt(s - 0.05));
  vec2 f = -back, sv = vec2(-f.y, f.x);
  // The beat runs down the body, growing toward the tail.
  float grow = 0.1 + 1.5 * pow(clamp(s, 0.0, 1.4), 1.5), wave = ph - s * uGait.y;
  float sway = uGait.x * len * grow * sin(wave);
  float bendy = uGait.x * (2.25 * sqrt(clamp(s, 0.0, 1.4)) * sin(wave) - uGait.y * grow * cos(wave));
  vec2 f2 = normalize(f - sv * bendy), s2 = vec2(-f2.y, f2.x);
  // Tall thin fish lean over a little, so we see their colours, not an edge.
  float lean = uGait.z * f.x / sqrt(f.x * f.x + 0.05);
  vec3 sideways = vec3(s2 * cos(lean), sin(lean)), up = vec3(-s2 * sin(lean), cos(lean));
  float high = iPose.x;
  vec3 w = vec3(spineAt(s) + sv * sway, high - uGait.w * len * max(s - 0.1, 0.0) * 0.5) + (sideways * p.y + up * p.z) * len;
  // Nose down at the coral.
  if (uNibble > 0.5) w.z += mood * (s - 0.5) * len * 0.5;
  // Where it swims is where it's seen: the sand under it is further down.
  w.y += high * uTilt;

  vNormal = vec3(-f2, 0.0) * n.x + sideways * n.y + up * n.z;
  // Each variety's own colours: the same paint, turned round the wheel.
  float c = cos(iLook.x), k = sin(iLook.x);
  vec3 t = vec3(0.57735);
  vColor = clamp(aColor.rgb * c + cross(t, aColor.rgb) * k + t * dot(t, aColor.rgb) * (1.0 - c), 0.0, 1.0);
  vFinish = vec2(aNormal.w, aColor.w);
  vSkin = vec2(aPos.x * 100.0, (aPos.y + aPos.z) * 100.0);
  vHigh = w.z;
  vShown = iLook.y;
  // Shadows soften with height, up to a point.
  vec2 slant = vec2(0.35, 0.55) * w.z + (uShade.xy - vec2(0.35, 0.55)) * min(w.z, 28.0);
  vec2 screen = uShade.w > 0.5 ? w.xy + slant : vec2(w.x, w.y - w.z * uTilt);
  float depth = uShade.w > 0.5 ? uShade.z : clamp(-dot(w, normalize(vec3(0.0, uTilt, 1.0))) / 8000.0, -0.99, 0.5);
  gl_Position = vec4(screen / uPx * 2.0 - 1.0, depth, 1.0);
}`;

const FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vColor;
in vec2 vFinish;
in vec2 vSkin;
in float vHigh;
in float vShown;
uniform vec4 uShade;
uniform float uShadeAlpha;
uniform float uTilt;
uniform float uDay;
uniform float uGlass;  // 1 for jelly: clear in the middle, bright at the edge
uniform vec3 uLight;
out vec4 o;
${LIT}
void main(){
  bool halo = vFinish.x < 0.0;
  if (uShade.w > 0.5) {
    if (halo) discard;
    float a = uShadeAlpha * mix(1.0, 0.4, uGlass) * vShown;
    o = vec4(vec3(0.0, 0.05, 0.08) * a, a);
    return;
  }
  float night = smoothstep(0.55, 1.0, uDay);
  vec3 N = normalize(vNormal);
  vec3 col = lit(vColor, N, vSkin, vFinish, night);
  if (uGlass > 0.5) {
    float facing = abs(dot(N, normalize(vec3(0.0, uTilt, 1.0))));
    // Its own light is sent brighter than it is solid: that's how the water
    // (RENDER) knows to let it through undimmed.
    vec3 glow = pow(vColor, vec3(1.6)) * night * vShown;
    if (halo) { o = vec4(glow * pow(facing, 3.0) * 0.16, 0.0); return; }
    float a = mix(0.96, 0.56, smoothstep(0.1, 0.9, facing)) * vShown;
    col = mix(col, vColor * 1.15, 0.5);
    float solid = a * mix(1.0, 0.3, night);
    o = vec4(min(col, 1.0) * solid + glow * vFinish.y * mix(0.75, 0.35, facing), solid);
    return;
  }
  o = vec4(min(col, 1.0), 1.0);
}`;

export type SwimmerPass = NonNullable<ReturnType<typeof createSwimmerPass>>;

export function createSwimmerPass(gl: WebGL2RenderingContext, link: (vs: string, fs: string) => WebGLProgram | null) {
  const p = link(VERT, FRAG);
  if (!p) return null;
  const u = Object.fromEntries(["uPx", "uTilt", "uGait", "uPuff", "uNibble", "uShade", "uShadeAlpha", "uDay", "uGlass", "uLight"].map((n) => [n, gl.getUniformLocation(p, n)]));
  // Used in turn, so we never write to one the card is still reading.
  const rows = [0, 1, 2].map(() => gl.createBuffer());
  let now = 0;
  const row = INSTANCE * 4;

  // One set-up per kind: its own body, and its own rows. They're modelled one
  // a frame while the sea fades in, so a phone isn't held up.
  const bodies = new Map<Kind, { vao: WebGLVertexArrayObject; vbo: WebGLBuffer; ibo: WebGLBuffer; count: number; halo: number }>();
  const model = (kind: Kind) => {
    const mesh = buildSwimmer(kind);
    const vao = gl.createVertexArray()!, vbo = gl.createBuffer()!, ibo = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    for (let i = 0; i < 9; i++) {
      gl.enableVertexAttribArray(i);
      if (i < 4) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, SWIMMER_STRIDE * 4, i * 16);
      else gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
    bodies.set(kind, { vao, vbo, ibo, count: mesh.indices.length, halo: mesh.halo });
  };

  const draw = (kind: Kind, s: Shoal, halo: boolean) => {
    const { first, count } = s.groups[kind], b = bodies.get(kind);
    if (!count || !b) return;
    gl.bindVertexArray(b.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, rows[now]);
    for (let i = 0; i < 5; i++) gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, row, first * row + i * 16);
    gl.uniform4fv(u.uGait, GAIT[kind]);
    gl.uniform1f(u.uPuff, kind === "puffer" ? 1 : 0);
    gl.uniform1f(u.uNibble, kind === "parrot" ? 1 : 0);
    gl.uniform1f(u.uGlass, kind === "jelly" ? 1 : 0);
    gl.drawElementsInstanced(gl.TRIANGLES, b.count - (halo ? 0 : b.halo), gl.UNSIGNED_SHORT, 0, count);
  };

  return {
    /** Model one more kind, or with `all` whoever is left. */
    model(all: boolean) {
      for (const kind of KINDS) {
        if (bodies.has(kind)) continue;
        model(kind);
        if (!all) return;
      }
    },
    ready(s: Shoal, f: Frame, css: [number, number]) {
      now = (now + 1) % rows.length;
      gl.bindBuffer(gl.ARRAY_BUFFER, rows[now]);
      gl.bufferData(gl.ARRAY_BUFFER, s.data, gl.DYNAMIC_DRAW, 0, s.count * INSTANCE);
      gl.useProgram(p);
      gl.uniform2f(u.uPx, css[0], css[1]);
      gl.uniform1f(u.uTilt, TILT);
      gl.uniform1f(u.uDay, f.day);
      gl.uniform3f(u.uLight, f.light[0] / 255, f.light[1] / 255, f.light[2] / 255);
    },
    /** One soft layer of everyone's shadow. Blending is the caller's. */
    shadow(s: Shoal, shade: [number, number, number, number], alpha: number) {
      gl.useProgram(p);
      gl.uniform4fv(u.uShade, shade);
      gl.uniform1f(u.uShadeAlpha, alpha);
      for (const kind of KINDS) draw(kind, s, false);
    },
    bodies(s: Shoal, night: boolean) {
      gl.useProgram(p);
      gl.uniform4f(u.uShade, 0, 0, 0, 0);
      for (const kind of KINDS) if (kind !== "jelly") draw(kind, s, false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      draw("jelly", s, night);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
    dispose() {
      for (const b of rows) gl.deleteBuffer(b);
      for (const b of bodies.values()) {
        gl.deleteBuffer(b.vbo);
        gl.deleteBuffer(b.ibo);
        gl.deleteVertexArray(b.vao);
      }
      gl.deleteProgram(p);
    },
  };
}
