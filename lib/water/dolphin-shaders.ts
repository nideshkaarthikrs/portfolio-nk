/**
 * Shaders for the dolphins. The body is bent along its spine in the vertex
 * shader, then split at the waterline: what's under goes on to be refracted
 * and tinted by the water (RENDER in shaders.ts), what's out is lit here,
 * wet and sharp, by the same sun as the surface's glint.
 *
 * World space is CSS px: x right, y down, z up out of the water. The view is
 * oblique: the surface (z = 0) lands exactly where the water draws it, and
 * height slides up the screen by `uTilt`.
 */

export const BODY_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;     // s, side, up (body lengths)
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aPart;
uniform vec3 uSpine[9];
uniform vec2 uPx;
uniform float uTilt;
uniform float uLen;
uniform float uRoll;
uniform float uPh;
uniform float uBeat;
uniform float uFlat;  // 1 when drawing the shadow on the sand
out vec3 vWorld;
out vec3 vNormal;
out vec3 vRest;
out float vUpness;
flat out float vPart;

vec3 spineAt(float s){
  float x = clamp(s, 0.0, 1.0) * 8.0;
  int i = min(int(x), 7);
  float t = x - float(i);
  vec3 a = uSpine[max(i - 1, 0)], b = uSpine[i], c = uSpine[i + 1], d = uSpine[min(i + 2, 8)];
  vec3 p = 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t + (3.0 * b - a - 3.0 * c + d) * t * t * t);
  // The fluke tips reach a little past the last point.
  return p + (uSpine[8] - uSpine[7]) * 8.0 * max(s - 1.0, 0.0);
}
vec3 upOf(vec3 t){ return normalize(vec3(0.0, 0.0, 1.0) - t * t.z); }
// Dolphins beat up and down, not side to side.
vec3 bodyAt(float s){
  vec3 t = normalize(spineAt(s + 0.02) - spineAt(s - 0.02));
  float amp = uBeat * 0.07 * uLen * (0.1 + 1.3 * s * s);
  return spineAt(s) + upOf(t) * amp * sin(uPh - 4.0 * s);
}

void main(){
  float s = aPos.x;
  vec3 t = normalize(bodyAt(s + 0.025) - bodyAt(s - 0.025));
  vec3 up = upOf(t);
  vec3 side = cross(t, up);
  float c = cos(uRoll), k = sin(uRoll);
  vec3 u2 = up * c + side * k;
  vec3 s2 = side * c - up * k;
  vec3 p = bodyAt(s) + (s2 * aPos.y + u2 * aPos.z) * uLen;
  vWorld = p;
  vNormal = t * aNormal.x + s2 * aNormal.y + u2 * aNormal.z;
  vRest = aPos;
  vUpness = aNormal.z;
  vPart = aPart;
  // On the sand, 80px down: the same light direction as the fish's shadows.
  vec2 screen = uFlat > 0.5 ? p.xy + vec2(0.35, 0.55) * max(p.z + 80.0, 0.0) : vec2(p.x, p.y - p.z * uTilt);
  float depth = dot(p, normalize(vec3(0.0, uTilt, 1.0)));
  gl_Position = vec4(screen / uPx * 2.0 - 1.0, uFlat > 0.5 ? 0.0 : clamp(-depth / 8000.0, -0.99, 0.99), 1.0);
}`;

export const BODY_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vRest;
in float vUpness;
flat in float vPart;
uniform float uLayer;  // 0 shadow, 1 under the water, 2 out of it
uniform float uLen;
uniform float uTilt;
uniform float uTime;
uniform float uDay;
uniform vec3 uWater;
uniform vec3 uLight;
out vec4 o;

float hash(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

vec3 skin(){
  vec3 cape = vec3(0.29, 0.335, 0.375), flank = vec3(0.6, 0.65, 0.68), belly = vec3(0.93, 0.93, 0.91);
  if (vPart > 2.5) return mix(cape, flank, 0.12);
  if (vPart > 1.5) return mix(cape, flank, 0.3);
  if (vPart > 0.5) return cape * 0.94;
  float s = vRest.x;
  // Dark above, pale below, with soft uneven edges between.
  float k = vUpness + (noise(vec2(s * 14.0, vRest.z * 40.0 + 3.0)) - 0.5) * 0.28;
  // The cape dips behind the fin, the belly's white runs out before the tail.
  float edge = 0.62 - 0.45 * smoothstep(0.5, 0.8, s);
  vec3 col = mix(flank, cape, smoothstep(edge - 0.32, edge + 0.24, k));
  col = mix(col, belly, smoothstep(0.05, -0.5, k) * (1.0 - smoothstep(0.6, 0.88, s)));
  float aside = abs(vRest.y);
  // Eye, with the darker patch around it.
  float eye = length((vec2(s, vRest.z) - vec2(0.15, -0.008)) * vec2(1.0, 1.25));
  if (aside > 0.03) {
    col = mix(col, cape * 0.8, smoothstep(0.022, 0.008, eye) * 0.6);
    col = mix(col, vec3(0.02, 0.025, 0.03), smoothstep(0.0075, 0.0055, eye));
  }
  // The line of the mouth, turned up at the corner.
  float lip = vRest.z + 0.004 - 0.012 * smoothstep(0.085, 0.128, s);
  if (s < 0.126) col = mix(col, cape * 0.5, smoothstep(0.0032, 0.0012, abs(lip)) * 0.85);
  // Blowhole.
  float hole = length((vec2(s, vRest.y) - vec2(0.158, 0.0)) * vec2(1.6, 1.0));
  if (vRest.z > 0.0) col = mix(col, vec3(0.05, 0.06, 0.07), smoothstep(0.009, 0.006, hole) * 0.8);
  return col;
}

void main(){
  if (uLayer < 0.5) { o = vec4(1.0); return; }
  // The waterline laps at the body a little.
  float line = sin(vWorld.x * 0.11 + uTime * 3.1) * 0.8 + sin(vWorld.y * 0.17 - uTime * 2.3) * 0.6;
  // The part under it runs on a little behind the part out of it: the water
  // bends one and not the other, and no gap should open between them.
  if (uLayer < 1.5 ? vWorld.z > line + 7.0 : vWorld.z < line) discard;

  vec3 V = normalize(vec3(0.0, uTilt, 1.0));
  vec3 L = normalize(vec3(-0.3, -0.45, 0.85));
  vec3 N = normalize(vNormal);
  if (dot(N, V) < 0.0) N = -N;
  vec3 base = skin();
  float sun = dot(N, L);

  if (uLayer < 1.5) {
    // Under: soft light from above, and the water closes over it with depth.
    float lit = 0.5 + 0.75 * pow(sun * 0.5 + 0.5, 1.4);
    float haze = clamp(-vWorld.z / (uLen * 0.4), 0.0, 1.0) * 0.3;
    vec3 col = mix(base * lit, uWater, haze);
    // By night the glow in the water catches its edges.
    col += uLight * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5) * 0.4 * smoothstep(0.5, 1.0, uDay);
    o = vec4(min(col, 1.0), 1.0);
    return;
  }

  // Out: wet skin under the open sky.
  float night = smoothstep(0.4, 1.0, uDay);
  float bright = mix(1.0, 0.62, night);
  vec3 sky = mix(vec3(0.82, 0.92, 1.0), uLight * 0.55 + uWater * 1.5, night) * bright;
  // Moonlight: paler than the glow in the water, so it stays a grey animal.
  vec3 beam = mix(uLight, vec3(0.62, 0.85, 0.92), night);
  vec3 ambient = mix(uWater * 0.75, sky, N.z * 0.5 + 0.5);
  float wrapSun = max(sun * 0.85 + 0.15, 0.0);
  vec3 col = base * (ambient * 0.7 + beam * wrapSun * 0.75 * bright);
  // A film of water running off: breaks the highlight into streaks.
  float film = noise(vec2(vRest.x * 26.0 - uTime * 2.5, atan(vRest.y, vRest.z) * 7.0)) - 0.5;
  vec3 Nw = normalize(N + vec3(film, film * 0.6, 0.0) * 0.12);
  vec3 H = normalize(L + V);
  float gloss = pow(max(dot(Nw, H), 0.0), 110.0) * 0.95 + pow(max(dot(Nw, H), 0.0), 22.0) * 0.16;
  // The fins are thin and matte; flat on to the sun they'd flash white.
  col += beam * gloss * mix(1.0, 0.6, night) * (vPart > 0.5 ? 0.18 : 1.0);
  float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.5);
  col = mix(col, mix(sky, uLight * 0.75, night), rim * mix(0.35, 0.75, night));
  // Still wet where it meets the sea: darker right at the waterline.
  col *= mix(0.78, 1.0, smoothstep(0.0, uLen * 0.03, vWorld.z));
  o = vec4(col, 1.0);
}`;


/** Droplets: soft points in the same space, drawn over the bodies. */
export const SPRAY_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aDrop;  // size (css px), seconds left
layout(location = 2) in vec3 aVel;
uniform vec2 uPx;
uniform float uTilt;
uniform float uDpr;
out float vFade;
out vec2 vAlong;
out float vLong;
void main(){
  float depth = dot(aPos, normalize(vec3(0.0, uTilt, 1.0)));
  gl_Position = vec4(vec2(aPos.x, aPos.y - aPos.z * uTilt) / uPx * 2.0 - 1.0, clamp(-depth / 8000.0, -0.99, 0.99), 1.0);
  // Fast drops blur into short streaks along their path.
  vec2 v = vec2(aVel.x, aVel.y - aVel.z * uTilt);
  float speed = length(v);
  vAlong = speed > 1.0 ? v / speed : vec2(1.0, 0.0);
  vLong = 1.0 + min(speed * 0.011 / aDrop.x, 3.5);
  gl_PointSize = max(aDrop.x * 1.5 * vLong, 1.5) * uDpr;
  vFade = clamp(aDrop.y * 4.0, 0.0, 1.0);
}`;

export const SPRAY_FRAG = /* glsl */ `#version 300 es
precision highp float;
in float vFade;
in vec2 vAlong;
in float vLong;
uniform float uDay;
uniform vec3 uWater;
uniform vec3 uLight;
out vec4 o;
void main(){
  // These are drawn y-down, so the point's own y runs the other way.
  vec2 p = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) - 0.5;
  vec2 q = vec2(dot(p, vAlong), dot(p, vec2(-vAlong.y, vAlong.x)) * vLong);
  float a = smoothstep(0.5, 0.18, length(q)) * vFade * mix(0.95, 0.6, (vLong - 1.0) / 3.5);
  float night = smoothstep(0.4, 1.0, uDay);
  // Lit from the upper left, like everything else; the plankton's glow by night.
  vec3 col = mix(mix(uWater, vec3(1.0), 0.72 - p.y * 0.5 - p.x * 0.3), uLight * 0.85, night * 0.8);
  o = vec4(min(col, 1.0) * a, a);
}`;
