/**
 * Shaders for the water. One full-screen triangle, two passes:
 *
 *  STEP   advances the surface one tick. r = height, g = last height,
 *         b = clarity: how clear the water is right here. Stirring adds
 *         clarity, it spreads a little and fades.
 *  RENDER looks down through that surface at the reef: the seabed (painted
 *         once, scrolled with parallax) and the animals (painted every
 *         frame). The surface bends the view and focuses the light; clear
 *         water is calm. Under text the water goes calm and even (uCalm), so
 *         every word sits on a steady background.
 */

export const MAX_DROPS = 16;
export const MAX_CLEAR = 12;

export const VERT = /* glsl */ `#version 300 es
out vec2 vUv;
void main(){
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const STEP = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uState;
uniform vec2 uTexel;
uniform float uAspect;
uniform int uDropCount;
uniform vec4 uDrops[${MAX_DROPS}];
uniform int uClearCount;
uniform vec4 uClear[${MAX_CLEAR}];
in vec2 vUv;
out vec4 o;

float splat(vec2 uv, vec4 s){
  vec2 d = uv - s.xy;
  d.x *= uAspect;
  return s.z * exp(-dot(d, d) / (s.w * s.w));
}

void main(){
  vec4 c = texture(uState, vUv);
  vec4 l = texture(uState, vUv - vec2(uTexel.x, 0.0));
  vec4 r = texture(uState, vUv + vec2(uTexel.x, 0.0));
  vec4 u = texture(uState, vUv + vec2(0.0, uTexel.y));
  vec4 d = texture(uState, vUv - vec2(0.0, uTexel.y));

  // Wave equation with a touch of damping.
  float h = 2.0 * c.r - c.g + (l.r + r.r + u.r + d.r - 4.0 * c.r) * 0.24;
  h *= 0.9952;
  for (int i = 0; i < ${MAX_DROPS}; i++) { if (i >= uDropCount) break; h += splat(vUv, uDrops[i]); }

  // Clarity: spreads a little, settles back slowly.
  float k = mix(c.b, (l.b + r.b + u.b + d.b) * 0.25, 0.18) * 0.9895;
  for (int i = 0; i < ${MAX_CLEAR}; i++) { if (i >= uClearCount) break; k += splat(vUv, uClear[i]); }

  // Soak up waves at the rim so nothing rings off the edges.
  vec2 e = min(vUv, 1.0 - vUv);
  h *= mix(0.92, 1.0, smoothstep(0.0, 0.025, min(e.x, e.y)));
  o = vec4(clamp(h, -1.5, 1.5), c.r, clamp(k, 0.0, 1.2), 1.0);
}`;

export const RENDER = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uState;
uniform sampler2D uBed;     // the seabed, floor space
uniform sampler2D uCast;    // the animals, screen space, premultiplied
uniform sampler2D uShadow;  // r: shadows of what floats on the surface
uniform sampler2D uCalm;    // r: where text sits
uniform vec2 uTexel;
uniform vec2 uPx;          // viewport, css px
uniform vec2 uRes;         // drawing buffer, device px
uniform vec2 uBedSize;     // seabed, css px
uniform float uTime;
uniform float uDay;        // 0 noon .. 1 night
uniform float uScroll;     // css px
uniform float uParallax;   // the seabed moves this fraction of the scroll
uniform float uTile;       // scale of the light net, css px
uniform float uHasBed;
uniform float uHasCast;
uniform float uHasShadow;
uniform float uTone;       // 0: the page's ink is dark, 1: it is light
uniform vec3 uWater;
uniform vec3 uLight;
in vec2 vUv;
out vec4 frag;

float hash(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
vec2 hash2(vec2 p){ return vec2(hash(p), hash(p + 19.19)); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// Distance from p to the nearest edge between drifting cells. Light gathers
// along these edges: the net of light on a sunlit seabed.
float cellEdge(vec2 p, float t){
  vec2 i = floor(p), f = fract(p);
  float a = 8.0, b = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y);
    vec2 o = 0.5 + 0.4 * sin(t + 6.2831 * hash2(i + g));
    vec2 r = g + o - f;
    float dd = dot(r, r);
    if (dd < a) { b = a; a = dd; } else if (dd < b) { b = dd; }
  }
  return sqrt(b) - sqrt(a);
}
float lightNet(vec2 p, float t){
  vec2 warp = vec2(noise(p * 0.4 + t * 0.06), noise(p * 0.4 - t * 0.05 + 5.1)) * 1.2;
  float a = cellEdge(p + warp, t * 0.6);
  float b = cellEdge(p * 1.37 + warp.yx + 3.3, -t * 0.5 + 2.0);
  float la = exp(-a * a * 55.0), lb = exp(-b * b * 75.0);
  return la * 0.65 + lb * 0.45 + la * lb * 1.2;
}

void main(){
  vec2 t = uTexel;
  vec4 S = texture(uState, vUv);
  float hc = S.r;
  float hl = texture(uState, vUv - vec2(t.x, 0.0)).r, hr = texture(uState, vUv + vec2(t.x, 0.0)).r;
  float hd = texture(uState, vUv - vec2(0.0, t.y)).r, hu = texture(uState, vUv + vec2(0.0, t.y)).r;
  float hpp = texture(uState, vUv + t).r, hmm = texture(uState, vUv - t).r;
  float hpm = texture(uState, vUv + vec2(t.x, -t.y)).r, hmp = texture(uState, vUv + vec2(-t.x, t.y)).r;
  float hx = (hr - hl) * 0.5, hy = (hu - hd) * 0.5;
  float hxx = hr - 2.0 * hc + hl, hyy = hu - 2.0 * hc + hd, hxy = (hpp - hpm - hmp + hmm) * 0.25;

  // Focused light, measured from how the surface squeezes the light rays.
  float A = 8.0;
  float det = (1.0 - A * hxx) * (1.0 - A * hyy) - A * A * hxy * hxy;
  float focus = clamp(pow(clamp(1.0 / max(abs(det), 0.07), 0.0, 6.0), 1.3), 0.0, 8.0);

  vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uPx;
  vec2 su = px / uPx;   // screen uv, row 0 at the top (canvas uploads)

  // Under text the water goes calm and even.
  float calmMask = texture(uCalm, su).r;
  float textCalm = smoothstep(0.0, 1.0, calmMask);

  // Stirred-clear water is calm too.
  float clarity = clamp(S.b, 0.0, 1.0);
  float calm = (1.0 - 0.85 * smoothstep(0.05, 0.7, clarity)) * (1.0 - 0.8 * textCalm);

  // Where the eye ray lands, bent by the slope.
  vec2 bent = vec2(hx, -hy) * 2.4 * uPx.y * calm;
  vec2 bed = px + bent;

  // The seabed scrolls slower than the surface: it's further away.
  vec2 floorP = bed + vec2(0.0, uScroll * uParallax);
  vec3 sand = vec3(0.93, 0.9, 0.81);
  vec3 sandSoft = sand;
  if (uHasBed > 0.5) {
    vec2 buv = floorP / uBedSize;
    // Gently swaying, like everything on a reef.
    buv += vec2(noise(floorP * 0.02 + uTime * 0.25), noise(floorP * 0.02 - uTime * 0.2 + 7.0)) * 1.2 / uBedSize - 0.6 / uBedSize;
    sand = texture(uBed, clamp(buv, 0.0, 1.0)).rgb;
    // The same reef far out of focus: what text sits on.
    sandSoft = textureLod(uBed, clamp(floorP / uBedSize, 0.0, 1.0), 5.5).rgb;
  }

  // The animals swim above the sand: bent a little less, they're nearer.
  vec4 fish = vec4(0.0);
  if (uHasCast > 0.5) fish = texture(uCast, (px + bent * 0.7) / uPx);

  // Light on the bed.
  vec2 lp = (floorP - uPx * 0.5 + vec2(hx, -hy) * 8.0 * uPx.y) / (uTile * 3.6);
  float net = lightNet(lp, uTime * 0.8);
  float lit = 0.88 + net * 0.3 + (focus - 1.0) * 0.12;
  lit = mix(1.0, lit, 0.35 + 0.65 * calm);

  // Shadows from whatever floats on the surface.
  float shade = 0.0;
  if (uHasShadow > 0.5) {
    vec2 off = vec2(0.012, 0.022) * uPx.y;
    shade = texture(uShadow, (bed - off) / uPx).r;
  }
  lit *= 1.0 - 0.2 * shade;

  // Seen through water: everything takes the water's tint (a lagoon by day,
  // deep blue at night), and the far-off sand sinks into the water's colour
  // more than the animals swimming above it.
  float night = smoothstep(0.55, 1.0, uDay);
  float lw = dot(uWater, vec3(0.2126, 0.7152, 0.0722));
  vec3 tint = uWater / max(lw, 0.02) * mix(0.82, 1.0, 1.0 - uDay) * min(lw * 1.45, 1.0);
  float absorb = mix(0.3, 0.5, smoothstep(0.0, 0.5, uDay)) + 0.15 * night;
  vec3 sandSeen = mix(sand * tint, uWater, absorb);
  vec3 fishSeen = mix(fish.rgb * tint, uWater * fish.a, absorb * 0.55);
  vec3 col = (sandSeen * (1.0 - fish.a) + fishSeen) * lit;

  // Light where the surface focuses it: sun by day, moonlight at night.
  float spike = max(focus - 1.4, 0.0) * 0.7 + net * net * 0.22;
  col += uLight * spike * mix(0.07, 0.04, uDay) * (1.0 - shade) * calm;

  // Night: bioluminescent plankton, twinkling on their own.
  if (night > 0.0) {
    vec2 g = floorP / 9.0;
    vec2 cell = floor(g);
    float h = hash(cell);
    if (h > 0.985) {
      float d = length(fract(g) - 0.5);
      float tw = 0.5 + 0.5 * sin(uTime * (1.0 + h * 3.0) + h * 40.0);
      col += uLight * smoothstep(0.35, 0.0, d) * tw * 0.5 * night;
    }
  }

  // The surface itself: a glint where it faces the sun.
  vec3 N = normalize(vec3(-hx * 8.0, -hy * 8.0, 1.0));
  vec3 H = normalize(vec3(-0.3, 0.45, 0.85) + vec3(0.0, 0.0, 1.0));
  float glint = pow(max(dot(N, H), 0.0), 160.0);
  col += glint * mix(vec3(1.0, 0.98, 0.9), uLight, uDay) * mix(0.9, 0.35, uDay) * (1.0 - textCalm);

  // Behind text: the reef goes out of focus and still, at the same overall
  // tone, so there is no edge where the calm begins.
  // (Times the light net's average, so it matches the lit reef around it.)
  vec3 soft = mix(sandSoft * tint, uWater, absorb) * 0.92;
  col = mix(col, soft, textCalm * 0.66);

  // The guarantee: behind text, the water's brightness stays on the far side
  // of the ink. Never darker than a floor when the ink is dark, never
  // brighter than a ceiling when it's light, whatever the reef, the light
  // or the animals are doing there. (WCAG luminance, so the bounds hold AA
  // for both ink and muted text; see lib/water/day.ts.)
  vec3 lin = pow(max(col, vec3(0.0)), vec3(2.2));
  float L = dot(lin, vec3(0.2126, 0.7152, 0.0722));
  vec3 up = L < 0.34 ? mix(lin, vec3(1.0), (0.34 - L) / (1.0 - L)) : lin;
  vec3 down = L > 0.11 ? lin * (0.11 / L) : lin;
  vec3 held = pow(mix(up, down, uTone), vec3(1.0 / 2.2));
  col = mix(col, held, smoothstep(0.2, 0.55, calmMask));

  col += (hash(vUv * uRes + fract(uTime)) - 0.5) * 0.012;
  frag = vec4(col, 1.0);
}`;
