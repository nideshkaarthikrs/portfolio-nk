import type { Dolphin } from "@/lib/sea/dolphins";
import type { Spray } from "@/lib/sea/spray";
import type { Solid } from "@/lib/sea/solid";
import type { Shoal } from "@/lib/sea/swimmers";
import { createDolphinPass, NOWHERE } from "./dolphin-pass";
import { createBoatPass } from "./boat-pass";
import type { BoatPose } from "@/lib/sea/boat";
import { createFloorPass } from "./floor-pass";
import { createSwimmerPass } from "./swimmer-pass";
import { MAX_CLEAR, MAX_DROPS, MAX_FOAM, RENDER, STEP, VERT } from "./shaders";

/**
 * The water, as a plain object around one WebGL2 context. It owns no loop:
 * the stage calls `step` and `render` from the site's single clock.
 */

export type Frame = {
  time: number;
  day: number;
  /** How golden the light is, 0..1. */
  warm: number;
  scroll: number;
  water: [number, number, number];
  light: [number, number, number];
};

type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number };

export type WaterEngine = NonNullable<ReturnType<typeof createWater>>;

export function createWater(canvas: HTMLCanvasElement, opts: { grid: number; maxDpr: number; samples: number; still: boolean }) {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    alpha: false,
    depth: false,
    powerPreference: "high-performance",
  });
  if (!gl) return null;
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return null;
  gl.getExtension("OES_texture_half_float_linear");

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error("water:", gl.getShaderInfoLog(s));
      gl.deleteShader(s);
      return null;
    }
    return s;
  };
  const link = (vs: string, fs: string) => {
    const v = compile(gl.VERTEX_SHADER, vs);
    const f = compile(gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return null;
    const p = gl.createProgram()!;
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    gl.deleteShader(v);
    gl.deleteShader(f);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.error("water:", gl.getProgramInfoLog(p));
      return null;
    }
    return p;
  };
  const stepP = link(VERT, STEP);
  const drawP = link(VERT, RENDER);
  if (!stepP || !drawP) return null;

  const locs = (p: WebGLProgram, names: string[]) =>
    Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)])) as Record<string, WebGLUniformLocation | null>;
  const su = locs(stepP, ["uState", "uTexel", "uAspect", "uDropCount", "uDrops", "uClearCount", "uClear", "uFoamCount", "uFoam", "uFoamDrift"]);
  const du = locs(drawP, [
    "uState", "uBed", "uInk", "uShadow", "uTexel", "uPx", "uRes", "uBedSize", "uTime", "uDay", "uWarm",
    "uScroll", "uParallax", "uTile", "uHasBed", "uHasInk", "uHasShadow", "uWater", "uLight",
    "uPodUnder", "uPodAir", "uPodShadow", "uPodBox", "uPodAirBox", "uPodShadeBox", "uFoamScroll", "uFoamLag",
    "uFloorLife", "uFloorBox",
  ]);

  const texture = (filter: number) => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  };
  const target = (w: number, h: number): Target => {
    const tex = texture(gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo, w, h };
  };

  // The sim grid follows the viewport's shape so waves spread evenly.
  const gridFor = (w: number, h: number): [number, number] =>
    w >= h ? [opts.grid, Math.max(32, Math.round((opts.grid * h) / w))] : [Math.max(32, Math.round((opts.grid * w) / h)), opts.grid];
  let [gw, gh] = gridFor(canvas.clientWidth || 1, canvas.clientHeight || 1);
  let state = [target(gw, gh), target(gw, gh)];
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const freeState = () => {
    for (const t of state) {
      gl.deleteFramebuffer(t.fbo);
      gl.deleteTexture(t.tex);
    }
  };
  let read = 0;
  const vao = gl.createVertexArray();

  const bedTex = texture(gl.LINEAR_MIPMAP_LINEAR);
  const inkTex = texture(gl.LINEAR);
  const shadowTex = texture(gl.LINEAR);
  let bedSize: [number, number] = [1, 1];
  let hasBed = false;
  let hasInk = false;
  let hasShadow = false;
  const upload = (tex: WebGLTexture, source: HTMLCanvasElement, premultiply = false) => {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (premultiply) gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    if (premultiply) gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  };

  // The dolphins. If their pass can't be made, the sea goes on without them.
  const podPass = createDolphinPass(gl, link, { samples: opts.samples });
  let pod: Dolphin[] = [];
  let spray: Spray | null = null;
  // Flavoland's boat sails in the dolphins' layers.
  const boatPass = podPass && createBoatPass(gl, link);
  let boat: BoatPose | null = null;
  // Who lives on the sand, drawn on the same canvas before them.
  const floorPass = podPass && createFloorPass(gl, link, podPass.layer);
  const swimmerPass = floorPass && createSwimmerPass(gl, link);
  let shoal: Shoal | null = null;
  let residents: Solid | null = null;
  let floorTop = 0;

  let cssW = 1;
  let cssH = 1;

  const drops: number[] = [];
  const clears: number[] = [];
  const foams: number[] = [];
  let foamDrift = 0;
  let foamScroll = 0;
  const dropData = new Float32Array(MAX_DROPS * 4);
  const clearData = new Float32Array(MAX_CLEAR * 4);
  const foamData = new Float32Array(MAX_FOAM * 4);

  return {
    gl,
    get width() {
      return cssW;
    },
    get height() {
      return cssH;
    },

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr);
      cssW = Math.max(canvas.clientWidth, 1);
      cssH = Math.max(canvas.clientHeight, 1);
      const w = Math.round(cssW * dpr);
      const h = Math.round(cssH * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      podPass?.resize(w, h);
      const [nw, nh] = gridFor(cssW, cssH);
      if (Math.abs(nw - gw) > 8 || Math.abs(nh - gh) > 8) {
        freeState();
        [gw, gh] = [nw, nh];
        state = [target(gw, gh), target(gw, gh)];
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        read = 0;
      }
    },

    /** A push on the surface at a point in css px. */
    drop(x: number, y: number, strength: number, radius: number) {
      if (drops.length >= MAX_DROPS * 4) return;
      drops.push(x / cssW, 1 - y / cssH, strength, radius / cssH);
    },

    /** Clear the water above a point, so the floor shows through. */
    clear(x: number, y: number, amount: number, radius: number) {
      if (clears.length >= MAX_CLEAR * 4) return;
      clears.push(x / cssW, 1 - y / cssH, amount, radius / cssH);
    },

    /** Churn the surface white at a point. */
    foam(x: number, y: number, amount: number, radius: number) {
      if (foams.length >= MAX_FOAM * 4) return;
      foams.push(x / cssW, 1 - y / cssH, amount, radius / cssH);
    },

    /** The foam drifts with the page, like the dolphins that made it. */
    scrollFoam(dy: number) {
      foamDrift += dy / cssH;
      // Foam made since the last tick hasn't been laid down yet: it moves too.
      for (let i = 1; i < foams.length; i += 4) foams[i] += dy / cssH;
      foamScroll += dy;
    },

    /** The seabed, painted once; `cssSize` is the floor it covers. */
    setBed(source: HTMLCanvasElement, cssSize: [number, number]) {
      upload(bedTex, source);
      gl.generateMipmap(gl.TEXTURE_2D);
      bedSize = cssSize;
      hasBed = true;
    },

    /** Ink in the water this frame, screen space, with alpha; or none. */
    setInk(source: HTMLCanvasElement | null) {
      hasInk = !!source;
      if (source) upload(inkTex, source, true);
    },

    setShadow(source: HTMLCanvasElement) {
      upload(shadowTex, source);
      hasShadow = true;
    },

    /** The pod for this frame. */
    setPod(dolphins: Dolphin[]) {
      pod = dolphins;
    },

    /** The seabed's residents, in floor space, and the floor y at the top of the screen. */
    setFloor(s: Solid, top: number) {
      residents = s;
      floorTop = top;
    },

    /** Everyone swimming over them who has a body, in screen space. */
    setShoal(s: Shoal) {
      shoal = s;
    },

    /** Flavoland's boat this frame, or none. */
    setBoat(b: BoatPose | null) {
      boat = b;
    },

    setSpray(s: Spray | null) {
      spray = s;
    },

    step() {
      const n = Math.min(drops.length / 4, MAX_DROPS);
      const m = Math.min(clears.length / 4, MAX_CLEAR);
      dropData.set(drops.slice(0, n * 4));
      clearData.set(clears.slice(0, m * 4));
      drops.length = 0;
      clears.length = 0;
      const k = foams.length / 4;
      foamData.set(foams);
      foams.length = 0;
      const src = state[read];
      const dst = state[read ^ 1];
      gl.useProgram(stepP);
      gl.bindVertexArray(vao);
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.viewport(0, 0, gw, gh);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform1i(su.uState, 0);
      gl.uniform2f(su.uTexel, 1 / gw, 1 / gh);
      gl.uniform1f(su.uAspect, cssW / cssH);
      gl.uniform1i(su.uDropCount, n);
      gl.uniform4fv(su.uDrops, dropData);
      gl.uniform1i(su.uClearCount, m);
      gl.uniform4fv(su.uClear, clearData);
      gl.uniform1i(su.uFoamCount, k);
      gl.uniform4fv(su.uFoam, foamData);
      gl.uniform1f(su.uFoamDrift, foamDrift);
      foamDrift = 0;
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      read ^= 1;
    },

    render(f: Frame) {
      swimmerPass?.model(opts.still);
      const sand = (residents && floorPass?.draw(residents, floorTop, f, [cssW, cssH], swimmerPass, shoal)) ?? NOWHERE;
      const css: [number, number] = [cssW, cssH];
      const seen = podPass?.draw(pod, spray, f, css, boat && boatPass ? boatPass.guest(boat, f, css) : null);
      const unit = Math.min(cssW, cssH);
      gl.useProgram(drawP);
      gl.bindVertexArray(vao);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, state[read].tex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, bedTex);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, shadowTex);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, inkTex);
      if (podPass) {
        [podPass.under, podPass.air, podPass.shadow].forEach((tex, i) => {
          gl.activeTexture(gl.TEXTURE4 + i);
          gl.bindTexture(gl.TEXTURE_2D, tex);
        });
      }
      if (floorPass) {
        gl.activeTexture(gl.TEXTURE7);
        gl.bindTexture(gl.TEXTURE_2D, floorPass.tex);
      }
      gl.uniform1i(du.uFloorLife, 7);
      gl.uniform4fv(du.uFloorBox, sand);
      gl.uniform1i(du.uPodUnder, 4);
      gl.uniform1i(du.uPodAir, 5);
      gl.uniform1i(du.uPodShadow, 6);
      gl.uniform4fv(du.uPodBox, seen?.under ?? NOWHERE);
      gl.uniform4fv(du.uPodAirBox, seen?.air ?? NOWHERE);
      gl.uniform4fv(du.uPodShadeBox, seen?.shade ?? NOWHERE);
      gl.uniform1f(du.uFoamLag, foamDrift);
      gl.uniform1f(du.uFoamScroll, foamScroll);
      gl.uniform1i(du.uState, 0);
      gl.uniform1i(du.uBed, 1);
      gl.uniform1i(du.uShadow, 2);
      gl.uniform1i(du.uInk, 3);
      gl.uniform2f(du.uTexel, 1 / gw, 1 / gh);
      gl.uniform2f(du.uPx, cssW, cssH);
      gl.uniform2f(du.uRes, canvas.width, canvas.height);
      gl.uniform2f(du.uBedSize, bedSize[0], bedSize[1]);
      gl.uniform1f(du.uTime, f.time);
      gl.uniform1f(du.uDay, f.day);
      gl.uniform1f(du.uWarm, f.warm);
      gl.uniform1f(du.uScroll, f.scroll);
      gl.uniform1f(du.uParallax, 0.4);
      gl.uniform1f(du.uTile, Math.max(unit / 34, 14));
      gl.uniform1f(du.uHasBed, hasBed ? 1 : 0);
      gl.uniform1f(du.uHasInk, hasInk ? 1 : 0);
      gl.uniform1f(du.uHasShadow, hasShadow ? 1 : 0);
      gl.uniform3f(du.uWater, f.water[0] / 255, f.water[1] / 255, f.water[2] / 255);
      gl.uniform3f(du.uLight, f.light[0] / 255, f.light[1] / 255, f.light[2] / 255);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },

    dispose() {
      freeState();
      swimmerPass?.dispose();
      floorPass?.dispose();
      boatPass?.dispose();
      podPass?.dispose();
      for (const t of [bedTex, inkTex, shadowTex]) gl.deleteTexture(t);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(stepP);
      gl.deleteProgram(drawP);
    },
  };
}
