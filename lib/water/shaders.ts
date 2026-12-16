/**
 * Shaders for the water. One full-screen triangle, two passes:
 *
 *  STEP   advances the surface one tick. r = height, g = last height,
 *         b = clarity: how clear the water is right here. Stirring adds
 *         clarity, it spreads a little and fades. a = foam, left by the
 *         dolphins: it spreads, fades and drifts with the page's scroll.
 *  RENDER looks down through that surface at the reef: the seabed (painted
 *         once, scrolled with parallax) and the animals (painted every
 *         frame). The surface bends the view and focuses the light; clear
 *         water is calm. The sea stays fully clear everywhere: text carries
 *         its own legibility (a halo, in CSS), not the water behind it.
 */

export const MAX_DROPS = 16;
export const MAX_CLEAR = 12;
export const MAX_FOAM = 12;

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
uniform int uFoamCount;
uniform vec4 uFoam[${MAX_FOAM}];
uniform float uFoamDrift;  // how far the foam moves up this tick, in uv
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

  // Foam: the same, but it rides along when the page scrolls.
  vec2 fuv = vUv - vec2(0.0, uFoamDrift), fs = uTexel * 1.5;
  float foam = 0.0;
  if (fuv.y > 0.0 && fuv.y < 1.0) {
    float round = (texture(uState, fuv + fs).a + texture(uState, fuv - fs).a
      + texture(uState, fuv + vec2(fs.x, -fs.y)).a + texture(uState, fuv + vec2(-fs.x, fs.y)).a) * 0.25;
    foam = mix(texture(uState, fuv).a, round, 0.07) * 0.985 - 0.0004;
  }
  for (int i = 0; i < ${MAX_FOAM}; i++) { if (i >= uFoamCount) break; foam += splat(vUv, uFoam[i]); }

  // Soak up waves at the rim so nothing rings off the edges.
  vec2 e = min(vUv, 1.0 - vUv);
  h *= mix(0.92, 1.0, smoothstep(0.0, 0.025, min(e.x, e.y)));
  o = vec4(clamp(h, -1.5, 1.5), c.r, clamp(k, 0.0, 1.2), clamp(foam, 0.0, 1.3));
}`;

export const RENDER = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uState;
uniform sampler2D uBed;     // the seabed, floor space
uniform sampler2D uInk;    // octopus ink, screen space, premultiplied
uniform sampler2D uShadow;  // r: shadows of what floats on the surface
uniform sampler2D uFloorLife;  // every animal but the dolphins, and their shadows
uniform vec4 uFloorBox;        // where that was drawn, css px
uniform sampler2D uPodUnder;   // the dolphins, the part in the water
uniform sampler2D uPodAir;     // the part out of it
uniform sampler2D uPodShadow;  // r: their shadow on the sand
// Where each of those was drawn, css px (x0, y0, x1, y1): outside it they hold
// nothing, and most of the screen is outside.
uniform vec4 uPodBox;
uniform vec4 uPodAirBox;
uniform vec4 uPodShadeBox;
uniform float uFoamLag;     // drift the simulation hasn't applied yet, uv
uniform float uFoamScroll;  // css px the foam has drifted, so its pattern goes with it
uniform vec2 uTexel;
uniform vec2 uPx;          // viewport, css px
uniform vec2 uRes;         // drawing buffer, device px
uniform vec2 uBedSize;     // seabed, css px
uniform float uTime;
uniform float uDay;        // 0 noon .. 1 night
uniform float uWarm;       // 1 when the sun is low and golden
uniform float uScroll;     // css px
uniform float uParallax;   // the seabed moves this fraction of the scroll
uniform float uTile;       // scale of the light net, css px
uniform float uHasBed;
uniform float uHasInk;
uniform float uHasShadow;
uniform vec3 uWater;
uniform vec3 uLight;
in vec2 vUv;
out vec4 frag;

// How strong a colour is: 0 sand and rock, 1 a bright fish. (A ratio, so it
// holds for premultiplied colour too.)
float vividness(vec3 c){
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  return smoothstep(0.2, 0.7, (hi - lo) / max(hi, 0.001));
}

bool within(vec2 p, vec4 b){ return p.x > b.x && p.y > b.y && p.x < b.z && p.y < b.w; }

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
  // Stirred-clear water is calm.
  float clarity = clamp(S.b, 0.0, 1.0);
  float calm = 1.0 - 0.85 * smoothstep(0.05, 0.7, clarity);

  // Where the eye ray lands, bent by the slope.
  vec2 bent = vec2(hx, -hy) * 2.4 * uPx.y * calm;
  vec2 bed = px + bent;

  // The seabed scrolls slower than the surface: it's further away.
  vec2 floorP = bed + vec2(0.0, uScroll * uParallax);
  vec3 sand = vec3(0.93, 0.9, 0.81);
  if (uHasBed > 0.5) {
    vec2 buv = floorP / uBedSize;
    // Gently swaying, like everything on a reef.
    buv += vec2(noise(floorP * 0.02 + uTime * 0.25), noise(floorP * 0.02 - uTime * 0.2 + 7.0)) * 1.2 / uBedSize - 0.6 / uBedSize;
    sand = texture(uBed, clamp(buv, 0.0, 1.0)).rgb;
  }

  vec4 ink = vec4(0.0);
  if (uHasInk > 0.5) ink = texture(uInk, bed / uPx);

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
  // Strong colours come through: tinted like the sand, a red crab would be
  // brown and every coral the same green.
  float keep = mix(0.6, 0.35, night), grey = dot(tint, vec3(0.2126, 0.7152, 0.0722));
  float sv = vividness(sand), vivid = sv;
  vec3 sandSeen = mix(sand * mix(tint, vec3(grey), keep * sv), uWater, absorb * (1.0 - 0.4 * sv));
  // Who lives on the sand, and who swims over it, through the same bent water.
  // (Bent a little less than the sand: they're nearer.)
  vec2 lifeP = px + bent * 0.8;
  if (within(lifeP, uFloorBox)) {
    vec4 life = texture(uFloorLife, lifeP / uPx);
    float lv = vividness(life.rgb);
    vec3 lifeSeen = mix(life.rgb * mix(tint, vec3(grey), keep * lv), uWater * life.a, absorb * 0.6 * (1.0 - 0.4 * lv));
    lifeSeen += life.rgb * mix(uLight, vec3(0.75, 0.85, 0.9), 0.5) * 0.26 * night;
    // Brighter than it is solid: it makes its own light.
    lifeSeen += max(life.rgb - life.a, 0.0) * 0.8;
    sandSeen = sandSeen * (1.0 - life.a) + lifeSeen;
    vivid = mix(vivid, lv, life.a);
  }
  vec3 col = sandSeen * (1.0 - ink.a) + mix(ink.rgb * tint, uWater * ink.a, absorb * 0.55);

  // The dolphins: nearest the surface, so they shade everything below them
  // and the water takes the least from them.
  if (within(bed, uPodShadeBox)) {
    float onSand = 0.0;
    for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++)
      onSand += texture(uPodShadow, (bed + (vec2(x, y) - 1.5) * 3.4) / uPx).r;
    col *= 1.0 - 0.3 * onSand / 16.0 * (1.0 - night * 0.7);
  }
  vec2 podP = px + bent * 0.7;
  if (within(podP, uPodBox)) {
    vec4 pod = texture(uPodUnder, podP / uPx);
    // By night the glowing water lights them a little, or they'd be lost in it.
    col = col * (1.0 - pod.a) + mix(pod.rgb * tint, uWater * pod.a, absorb * 0.35) + pod.rgb * mix(uLight, vec3(0.6, 0.85, 0.9), 0.4) * 0.3 * night;
  }
  col *= lit;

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
  col += glint * mix(vec3(1.0, 0.98, 0.9), uLight, uDay) * mix(0.9, 0.35, uDay);

  // A low sun. Gold over teal only makes mud, so the water goes dusky violet
  // first; the net of light and the sky lying on the surface are peach.
  if (uWarm > 0.0) {
    float deep = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(col, vec3(0.62, 0.8, 1.5) * deep, uWarm * 0.38 * (1.0 - vivid * 0.8));
    float toSun = 1.0 - smoothstep(0.0, 1.25, length((px / uPx - vec2(0.62, -0.12)) * vec2(0.75, 1.0)));
    float swell = noise(px * vec2(0.004, 0.015) + vec2(uTime * 0.05, -uTime * 0.12)) * 0.6 + noise(px * vec2(0.011, 0.045) - uTime * 0.1) * 0.4;
    float facing = smoothstep(0.004, 0.11, dot(vec2(-hx, -hy) * 8.0, normalize(vec2(-0.55, 0.83))));
    vec3 sky = mix(vec3(0.74, 0.3, 0.46), vec3(1.0, 0.52, 0.34), toSun);
    col = mix(col, sky, uWarm * (0.05 + 0.4 * toSun * smoothstep(0.2, 0.8, swell)) * (1.0 - vivid * 0.5));
    col += vec3(1.0, 0.55, 0.36) * uWarm * calm * (facing * 0.26 + net * net * 0.035);
  }

  // Foam: solid where it's fresh, breaking into lace as it goes, over a
  // cloud of bubbles just under the surface.
  float foam = texture(uState, vUv - vec2(0.0, uFoamLag)).a;
  if (foam > 0.004) {
    vec2 q = px + bent * 0.25 + vec2(0.0, uFoamScroll);
    q += (vec2(noise(q * 0.045 + uTime * 0.18), noise(q * 0.045 - uTime * 0.15 + 9.0)) - 0.5) * 14.0;
    float web = 1.0 - smoothstep(0.0, 0.34, cellEdge(q / 9.0, uTime * 0.35));
    float grainy = noise(q * 0.55) * 0.45 + noise(q * 0.16 + 4.0) * 0.55;
    float body = clamp(foam * 1.5, 0.0, 1.0);
    float lace = smoothstep(1.02 - body, 1.5 - body, web * 0.5 + grainy * 0.75);
    vec3 white = mix(mix(vec3(1.0), uWater, 0.06), uLight * 0.8, night);
    col = mix(col, mix(uWater, white, 0.5), smoothstep(0.0, 0.9, foam) * 0.4);
    col = mix(col, white, lace * smoothstep(0.0, 0.12, foam) * mix(0.75, 0.6, night));
  }

  // Whatever of a dolphin is out of the water is in front of all of it.
  if (within(px, uPodAirBox)) {
    vec4 pod = texture(uPodAir, px / uPx);
    col = col * (1.0 - pod.a) + pod.rgb;
  }

  col += (hash(vUv * uRes + fract(uTime)) - 0.5) * 0.012;
  frag = vec4(col, 1.0);
}`;
