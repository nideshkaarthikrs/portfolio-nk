/**
 * Shaders for the water. One full-screen triangle, two passes:
 *
 *  STEP   advances the surface one tick. r = height, g = last height,
 *         b = clarity: how clear the water is right here. Stirring adds
 *         clarity, it spreads a little and fades.
 *  RENDER looks down through that surface at the floor: a graph-paper bed
 *         with the build drawn on it. The surface bends the view and focuses
 *         the light; clarity brings the drawing into focus.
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
uniform sampler2D uFloor;
uniform sampler2D uShadow;
uniform vec2 uTexel;
uniform vec2 uPx;          // viewport, css px
uniform vec2 uRes;         // drawing buffer, device px
uniform vec2 uFloorSize;   // floor drawing, css px
uniform float uTime;
uniform float uDay;        // 0 noon .. 1 night
uniform float uDepth;      // 0 hero with walls .. 1 open water
uniform float uScroll;     // css px
uniform float uParallax;   // the floor moves this fraction of the scroll
uniform float uInset;      // wall width at depth 0, css px
uniform float uTile;       // grid cell, css px
uniform float uHasFloor;
uniform float uHasShadow;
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
// along these edges, which is what the net of light on a pool floor is.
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

float gridLines(vec2 g, float width){
  vec2 f = abs(fract(g + 0.5) - 0.5);
  vec2 w = fwidth(g) * 1.2;
  vec2 line = 1.0 - smoothstep(vec2(width), vec2(width) + w, f);
  return max(line.x, line.y);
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

  // Clear water is calm water: where it has been stirred clear, the surface
  // barely bends the view, so the drawing below can be read.
  float clarity = clamp(S.b, 0.0, 1.0);
  float calm = 1.0 - 0.88 * smoothstep(0.05, 0.7, clarity);

  // Where the eye ray lands, bent by the slope.
  vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uPx;
  vec2 bed = px + vec2(hx, -hy) * 2.4 * uPx.y * calm;

  // Walls: a rim in perspective that slides out of view as we go deeper.
  float inset = uInset * (1.0 - 1.25 * uDepth);
  float wall = 0.0;       // 0 on the floor, 1 at the top of a wall
  float wallShade = 1.0;
  vec2 fpos = bed;        // where on the floor (or wall) we are, css px
  if (inset > 0.5) {
    vec4 edge = vec4(bed.x, uPx.x - bed.x, bed.y, uPx.y - bed.y) / inset;
    float m = min(min(edge.x, edge.y), min(edge.z, edge.w));
    if (m < 1.0) {
      float q = clamp(m, 0.0, 1.0);
      wall = 1.0 - q;
      // Down the wall, the grid compresses: a cheap perspective.
      float down = (1.0 - q) * 3.0 * inset;
      if (m == edge.x) { fpos = vec2(-down, bed.y); wallShade = 0.82; }
      else if (m == edge.y) { fpos = vec2(uPx.x + down, bed.y); wallShade = 1.06; }
      else if (m == edge.z) { fpos = vec2(bed.x, -down); wallShade = 0.9; }
      else { fpos = vec2(bed.x, uPx.y + down); wallShade = 1.04; }
    }
  }

  // The floor scrolls slower than the surface: it's further away.
  vec2 floorP = fpos + vec2(0.0, uScroll * uParallax);

  // Graph paper: fine cells, a heavier line every fifth.
  vec2 g = floorP / uTile;
  float minor = gridLines(g, 0.012);
  float major = gridLines(g / 5.0, 0.006);
  float paper = 1.0 - minor * 0.07 - major * 0.14;

  // The drawing: soft and faint until the water is stirred clear above it.
  float ink = 0.0;
  if (uHasFloor > 0.5 && wall == 0.0) {
    vec2 fuv = floorP / uFloorSize;
    if (fuv.x >= 0.0 && fuv.x <= 1.0 && fuv.y >= 0.0 && fuv.y <= 1.0) {
      float lod = (1.0 - clarity) * mix(1.5, 3.2, uDepth);
      float a = textureLod(uFloor, fuv, lod).a;
      ink = a * mix(0.42, 1.0, smoothstep(0.0, 0.6, clarity));
    }
  }

  // Light on the bed.
  vec2 lp = (floorP - uPx * 0.5 + vec2(hx, -hy) * 8.0 * uPx.y) / (uTile * 3.6);
  float net = lightNet(lp, uTime * 0.8);
  float lit = 0.9 + net * 0.26 + (focus - 1.0) * 0.12;
  lit = mix(1.0, lit, 0.35 + 0.65 * calm);
  lit *= mix(1.0, 0.8, wall) * wallShade;

  // Shadows from whatever floats on the surface.
  float shade = 0.0;
  if (uHasShadow > 0.5) {
    vec2 off = vec2(0.012, 0.022) * uPx.y * (1.0 + uDepth);
    vec2 su = (bed - off) / uPx;   // canvas upload: row 0 is the top
    shade = texture(uShadow, su).r;
  }
  lit *= 1.0 - 0.2 * shade;

  // Compose around the water's own colour, so the average tone stays where
  // the text expects it to be.
  vec3 col = uWater * paper * lit;
  vec3 drawCol = mix(uWater * 0.32, uLight * 0.95, smoothstep(0.55, 0.95, uDay));
  col = mix(col, drawCol, ink * (1.0 - shade * 0.5));
  // Rim water is shallower: a little brighter.
  col *= 1.0 + 0.16 * wall * (1.0 - uDay);

  // Light where the surface focuses it: sun by day, pool lights at night.
  float spike = max(focus - 1.4, 0.0) * 0.7 + net * net * 0.22;
  col += uLight * spike * mix(0.07, 0.045, uDay) * (1.0 - shade) * calm;

  // Night: two lamps in the walls, low and warm against the dark.
  float night = smoothstep(0.55, 1.0, uDay);
  if (night > 0.0) {
    vec2 n = px / uPx.y;
    float lamps = exp(-pow(length(n - vec2(0.0, 0.85)), 2.0) * 3.0) + exp(-pow(length(n - vec2(uPx.x / uPx.y, 0.25)), 2.0) * 4.0);
    col += uLight * lamps * 0.07 * night;
  }

  // The surface itself: a glint where it faces the sun.
  vec3 N = normalize(vec3(-hx * 8.0, -hy * 8.0, 1.0));
  vec3 H = normalize(vec3(-0.3, 0.45, 0.85) + vec3(0.0, 0.0, 1.0));
  float glint = pow(max(dot(N, H), 0.0), 160.0);
  col += glint * mix(vec3(1.0, 0.98, 0.9), uLight, uDay) * mix(0.9, 0.35, uDay);

  col += (hash(vUv * uRes + fract(uTime)) - 0.5) * 0.012;
  frag = vec4(col, 1.0);
}`;
