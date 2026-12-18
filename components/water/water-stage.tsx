"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cancelFrame, frame } from "motion/react";
import { useLenis } from "lenis/react";
import { useReducedMotion } from "@/lib/use-media-query";
import { createWater, type WaterEngine } from "@/lib/water/engine";
import { easeDay, haloAt, lightAt, scrollToDay, toHex, toneAt, warmAt, waterAt } from "@/lib/water/day";
import { life, water, type Tap } from "@/lib/water/bus";
import { dive } from "@/lib/dive";
import { inView, nearestOf, spotOf, touched } from "@/lib/sea/hit";
import { startNow } from "@/lib/water/clock";
import { cast, scrollBy, step as swim, type Animal, type Gather, type Rect, type World } from "@/lib/sea/swim";
import { boatAt, type BoatPose } from "@/lib/sea/boat";
import { scenesIn, type SceneBox, type Scenes } from "@/lib/sea/scenes";
import { CSN_CENTER, CSN_CREATORS, CSN_RING, CSN_SIZE } from "@/lib/csn";
import { createPod, GRAVITY, leaping, podSize, requestLeap, scrollPod, stepPod, type Pod, type PodWorld, type SeaEvent } from "@/lib/sea/dolphins";
import { createFloor, growFloor, stepFloor, type Floor, type FloorWorld } from "@/lib/sea/floor-life";
import { sculptFloor } from "@/lib/sea/floor-solid";
import { paintInk } from "@/lib/sea/ink";
import { createSolid } from "@/lib/sea/solid";
import { layOut } from "@/lib/sea/swimmers";
import { createSpray, emit, scrollSpray, shed, stepSpray } from "@/lib/sea/spray";
import { paintSeabed } from "@/lib/sea/reef";

const STEP = 1 / 60;
const PARALLAX = 0.4;
/** Seabed built beyond the screen's edges, floor px. */
const MARGIN = 40;
/** What's at the surface drifts with this much of the scroll. */
const SURFACE = 0.5;
/** What each thing a dolphin does to the water: push, width, foam, its width. Widths in body lengths. */
const SPLASH: Record<SeaEvent["type"], [number, number, number, number]> = {
  bulge: [0.04, 0.18, 0, 0],
  exit: [0.055, 0.14, 0.8, 0.16],
  entry: [0.09, 0.17, 1.2, 0.24],
  breath: [0.05, 0.08, 0.2, 0.08],
};

/** Which school comes in from which of CSN's creators: blue tangs, yellow tangs, anthias, parrotfish. */
const CSN_SCHOOLS = [1, 2, 4, 5];

/** Where the visitor's clock starts the day. Read once a minute, not once a frame. */
let start = 0;

/** The day the page's scroll asks for. */
function targetDay(y: number) {
  const root = document.documentElement;
  const vh = window.innerHeight;
  return scrollToDay(y, vh, Math.max(root.scrollHeight - vh, 1), start);
}

/** Push the time of day into CSS: every colour on the page follows these. */
function applyDay(day: number) {
  const root = document.documentElement;
  root.style.setProperty("--day", day.toFixed(3));
  root.style.setProperty("--water", toHex(waterAt(day)));
  root.style.setProperty("--halo", haloAt(day).toFixed(3));
  const tone = toneAt(day);
  if (root.dataset.tone !== tone) root.dataset.tone = tone;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The sea under the page: a reef on the seabed, animals swimming over it,
 * and the water surface on top, all on motion's frame loop (the site's one
 * clock). Under reduced motion it paints one still frame and only repaints
 * when the light changes with scroll.
 */
export function WaterStage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scrollRef = useRef(0);
  const reduced = useReducedMotion();
  const [live, setLive] = useState(false);

  // The shown day eases toward the scrolled one on the water's clock. Without
  // the water, it follows the scroll directly.
  const dayRef = useRef(0);
  const easingRef = useRef(false);
  useLenis(({ scroll }) => {
    scrollRef.current = scroll;
    if (!easingRef.current) applyDay((dayRef.current = targetDay(scroll)));
  });
  // Before paint: in development React clears what the layout's script set.
  useLayoutEffect(() => {
    start = startNow();
    scrollRef.current = window.scrollY;
    applyDay((dayRef.current = targetDay(window.scrollY)));
    // Stay a while and the light moves on; the water eases into it.
    const timer = window.setInterval(() => {
      start = startNow();
      if (!easingRef.current) applyDay((dayRef.current = targetDay(scrollRef.current)));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const still = reduced;
    const phone = window.matchMedia("(max-width: 767px), (pointer: coarse)").matches;
    const engine: WaterEngine | null = createWater(canvas, { grid: phone ? 256 : 512, maxDpr: phone ? 1.25 : 1.5, samples: phone ? 2 : 4, still });
    if (!engine) return;
    engine.resize();

    let disposed = false;
    let time = 4.2;
    let acc = 0;

    // ---- the seabed, painted once (again when the page changes size) ------
    let bedFor = "";
    // Who lives on it. They're placed along the whole floor and scroll with it.
    let floor: Floor | null = null;
    let floorFor = 0;
    const residents = createSolid();
    /** When, and for which stretch of floor, they were last built. */
    let builtAt = -1;
    let builtFor = NaN;
    const paintBed = () => {
      const vh = engine.height;
      const pageH = document.documentElement.scrollHeight;
      const h = Math.ceil(vh + Math.max(pageH - vh, 0) * PARALLAX + vh * 0.25);
      const key = `${engine.width}x${h}`;
      if (key === bedFor) return;
      bedFor = key;
      const scale = Math.min(phone ? 1 : 0.8, 15000 / h);
      engine.setBed(paintSeabed(engine.width, h, scale), [engine.width, h]);
      if (floor && floorFor === engine.width) growFloor(floor, engine.width, h);
      else floor = createFloor(engine.width, h, vh);
      floorFor = engine.width;
    };
    paintBed();
    const floorWorld: FloorWorld = { t: 0, top: 0, W: engine.width, H: engine.height, stir: null };
    const liveOnFloor = () => {
      if (!floor) return;
      const { stir } = world;
      floorWorld.t = time;
      floorWorld.top = scrollRef.current * PARALLAX;
      floorWorld.W = engine.width;
      floorWorld.H = engine.height;
      floorWorld.stir = stir ? { x: stir.x, y: stir.y + floorWorld.top, age: stir.age } : null;
      stepFloor(floor, floorWorld, STEP);
    };

    // ---- the animals --------------------------------------------------------
    const inkCanvas = document.createElement("canvas");
    const ictx = inkCanvas.getContext("2d")!;
    const world: World = { W: engine.width, H: engine.height, t: 0, avoid: [], stir: null };
    // Let them settle into a natural spread before the first frame, and if
    // that's the only frame, long enough to swim clear of the words.
    const newCast = () => {
      const fish = cast(engine.width, engine.height);
      if (still) readTextBoxes();
      for (let i = 0; i < (still ? 900 : 180); i++) {
        world.t = i * STEP;
        swim(fish, world, STEP);
      }
      return fish;
    };

    // ---- the dolphins ---------------------------------------------------------
    const podWorld: PodWorld = { W: engine.width, H: engine.height, t: 0, avoid: [], scrolling: false };
    const newPod = (): Pod => {
      const p = createPod(engine.width, engine.height);
      if (!still) return p;
      // One still frame: let them swim into view, under the water, and hold.
      p.nextLeap = Infinity;
      for (let i = 0; i < 60 * 30; i++) {
        podWorld.t = i * STEP;
        stepPod(p, podWorld, STEP);
        if (i > 60 * 9 && p.dolphins.every((d) => d.phase === "cruise" && d.z < -d.len * 0.2)) break;
      }
      return p;
    };
    let pod = newPod();
    engine.setPod(pod.dolphins);
    const spray = createSpray(phone ? 200 : undefined);
    if (!still) engine.setSpray(spray);
    const splash = (e: SeaEvent) => {
      const [push, width, foam, spread] = SPLASH[e.type];
      // Water never breaks evenly: a few uneven pushes and patches of foam,
      // not one neat ring.
      const near = (r: number) => (Math.random() - 0.5) * 2 * r * e.len;
      for (let i = 0; i < 4; i++) engine.drop(e.x + near(0.13), e.y + near(0.11), push * (0.2 + 0.4 * Math.random()), e.len * width * (0.45 + 0.5 * Math.random()));
      if (foam) {
        engine.foam(e.x, e.y, foam * 0.6, e.len * spread * 0.6);
        for (let i = 0; i < 4; i++) engine.foam(e.x + near(spread), e.y + near(spread * 0.8), foam * (0.2 + 0.4 * Math.random()), e.len * spread * (0.25 + 0.5 * Math.random()));
      }
      emit(spray, e, Math.random);
      // The small fish near a landing scatter, as they do from a hand.
      if (e.type === "entry") world.stir = { x: e.x, y: e.y, age: 0 };
    };
    // While a body is passing through the surface, it keeps churning there.
    const churn = (d: Pod["dolphins"][number]) => {
      if (d.phase !== "air" && d.phase !== "reenter") return;
      const s = d.spine;
      for (let i = 5; i < s.length; i += 3) {
        const a = s[i - 3], b = s[i];
        if (a > 0 === b > 0) continue;
        const u = a / (a - b);
        engine.foam(s[i - 5] + (s[i - 2] - s[i - 5]) * u, s[i - 4] + (s[i - 1] - s[i - 4]) * u, 0.05, d.len * 0.09);
        return;
      }
    };
    const swimPod = () => {
      podWorld.t = time;
      for (const e of stepPod(pod, podWorld, STEP)) splash(e);
      for (const d of pod.dolphins) {
        churn(d);
        shed(spray, d, STEP, Math.random);
      }
      stepSpray(spray, GRAVITY * pod.dolphins[0].len, STEP);
    };
    // How fast the page is moving: nobody starts a leap in a moving sea.
    let pace = 0;
    if (process.env.NODE_ENV === "development") Object.assign(window, { __sea: { leap: () => requestLeap(pod), pod: () => pod, floor: () => floor, cast: () => animals } });

    const showAnimals = (day: number) => {
      const top = scrollRef.current * PARALLAX;
      engine.setShoal(layOut(animals, engine.width, engine.height, smooth(0.55, 1, day)));
      if (!floor) return;
      // They barely move: thirty times a second is plenty, with enough built
      // above and below the screen to scroll into meanwhile.
      if (still || time - builtAt > 1 / 31 || !(Math.abs(top - builtFor) < MARGIN)) {
        sculptFloor(residents, floor, top - MARGIN, engine.height + MARGIN * 2, time);
        builtAt = time;
        builtFor = top;
      }
      engine.setFloor(residents, top);
      if (!floor.puffs.length) return engine.setInk(null);
      // A cloud needs no detail: a quarter of the size will do.
      const w = Math.max(4, Math.round(engine.width * 0.25));
      const h = Math.max(4, Math.round(engine.height * 0.25));
      if (inkCanvas.width !== w || inkCanvas.height !== h) [inkCanvas.width, inkCanvas.height] = [w, h];
      ictx.setTransform(1, 0, 0, 1, 0, 0);
      ictx.clearRect(0, 0, w, h);
      ictx.setTransform(w / engine.width, 0, 0, h / engine.height, 0, 0);
      paintInk(ictx, floor.puffs, top);
      engine.setInk(inkCanvas);
    };

    // ---- the projects the sea acts out ---------------------------------------
    let scenes: Scenes = {};
    /** The scroll when they were last read: they move with the page since. */
    let scenesAt = 0;
    let sailed = 0;
    let boat: BoatPose | null = null;
    const readScenes = () => {
      const boxes: SceneBox[] = [];
      for (const el of document.querySelectorAll<HTMLElement>("[data-scene]")) {
        const b = el.getBoundingClientRect();
        boxes.push({ name: el.dataset.scene ?? "", x: b.left, y: b.top, w: b.width, h: b.height });
      }
      scenes = scenesIn(boxes, engine.width, engine.height);
      scenesAt = scrollRef.current;
      // The four schools come in from the drawing's four creators.
      const csn = scenes.csn;
      if (!csn || still) world.gather = null;
      else {
        const k = csn.w / CSN_SIZE.w, at = (x: number, y: number): [number, number] => [csn.x + x * k, csn.y + y * k];
        const [x, y] = at(CSN_CENTER.x, CSN_CENTER.y);
        const from = Object.fromEntries(CSN_SCHOOLS.map((g, i) => [g, at(CSN_CREATORS[i].x, CSN_CREATORS[i].y)]));
        world.gather = { x, y, r: CSN_RING * 1.5 * k, from, age: world.gather?.age ?? 0 };
        gatherAt = { x, y };
      }
    };
    let gatherAt = { x: 0, y: 0 };
    /** Moved along with the page since the scenes were read. */
    const followScroll = (g: Gather | null | undefined) => {
      if (g) g.y = gatherAt.y - (scrollRef.current - scenesAt);
    };
    const placeBoat = (dt: number) => {
      const lane = scenes.flavoland;
      if (!lane) return (boat = null);
      if (still) return (boat = boatAt(lane, engine.width, 0, true));
      sailed += dt;
      return (boat = boatAt({ ...lane, y: lane.y - (scrollRef.current - scenesAt) }, engine.width, sailed));
    };
    // The boat leaves a wake: a push at the stern and foam off the bow and stern.
    let wakeTick = 0;
    const wake = () => {
      if (!boat || ++wakeTick % 2) return;
      const { x, y, len, turn } = boat, c = Math.cos(turn), s = Math.sin(turn);
      // Churned white behind the propeller, and a bow wave peeling off both sides.
      engine.drop(x - c * len * 0.5, y - s * len * 0.5, 0.018, len * 0.05);
      engine.foam(x - c * len * 0.53, y - s * len * 0.53, 0.3, len * 0.045);
      engine.foam(x + c * len * 0.5, y + s * len * 0.5, 0.12, len * 0.025);
      for (const side of [1, -1]) engine.foam(x + c * len * 0.4 - s * side * len * 0.12, y + s * len * 0.4 + c * side * len * 0.12, 0.1, len * 0.025);
    };

    // ---- text: where it is, so the animals swim around it rather than under
    // it. (The sea itself stays clear; text carries its own halo, in CSS.)
    const shadow = document.createElement("canvas");
    const sctx = shadow.getContext("2d")!;
    let maskDirty = true;
    let lastMaskScroll = -1;
    const readTextBoxes = () => {
      readScenes();
      // Dived in: the words have gone, and the sea is everyone's.
      if (dive.on) {
        world.avoid = podWorld.avoid = [];
        return;
      }
      const avoid: Rect[] = [];
      const range = document.createRange();
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const parent = n.parentElement;
        if (!parent || !n.textContent?.trim()) continue;
        // The CSN drawing's labels have their own halo, and the schools circle among them.
        if (parent.closest("script, style, noscript, .sr-only, [data-scene='csn']")) continue;
        range.selectNodeContents(n);
        const b = range.getBoundingClientRect();
        if (b.width < 1 || b.bottom < -40 || b.top > engine.height + 40) continue;
        avoid.push({ x: b.left, y: b.top, w: b.width, h: b.height });
      }
      world.avoid = avoid;
      // A leap behind a photo would be lost, so the dolphins mind those too.
      const solid: Rect[] = [];
      for (const el of document.querySelectorAll("main img, main video, main pre, main iframe")) {
        const b = el.getBoundingClientRect();
        if (b.width > 1 && b.bottom > -40 && b.top < engine.height + 40) solid.push({ x: b.left, y: b.top, w: b.width, h: b.height });
      }
      // Nor does a dolphin leap where the boat sails.
      const lane = scenes.flavoland;
      if (lane) solid.push({ x: -200, y: lane.y, w: engine.width + 400, h: lane.h });
      podWorld.avoid = solid.length ? avoid.concat(solid) : avoid;
    };

    let animals: Animal[] = newCast();

    // Shadows of what floats on the surface: the hero's words and buttons.
    const drawShadows = () => {
      const k = 0.5;
      const w = Math.max(4, Math.round(engine.width * k));
      const h = Math.max(4, Math.round(engine.height * k));
      if (shadow.width !== w || shadow.height !== h) {
        shadow.width = w;
        shadow.height = h;
      }
      sctx.clearRect(0, 0, w, h);
      sctx.fillStyle = "#fff";
      sctx.filter = "blur(3.5px)";
      const range = document.createRange();
      for (const el of dive.on ? [] : document.querySelectorAll<HTMLElement>("[data-float]")) {
        const box = el.getBoundingClientRect();
        if (box.bottom < 0 || box.top > engine.height) continue;
        const alpha = Number(getComputedStyle(el).opacity);
        if (!alpha) continue;
        sctx.globalAlpha = Math.min(alpha, 1) * (el.dataset.float === "solid" ? 0.8 : 0.9);
        if (el.dataset.float === "solid") {
          sctx.beginPath();
          sctx.roundRect(box.left * k, box.top * k, box.width * k, box.height * k, (box.height / 2) * k);
          sctx.fill();
          continue;
        }
        // Text casts its own letters, word by word.
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          const text = n.textContent ?? "";
          const parent = n.parentElement;
          if (!text.trim() || !parent || parent.closest(".sr-only")) continue;
          const cs = getComputedStyle(parent);
          const size = parseFloat(cs.fontSize);
          sctx.font = `${cs.fontWeight} ${size * k}px ${cs.fontFamily}`;
          sctx.letterSpacing = `${(parseFloat(cs.letterSpacing) || 0) * k}px`;
          for (const m of text.matchAll(/\S+/g)) {
            range.setStart(n, m.index);
            range.setEnd(n, m.index + m[0].length);
            const r = range.getBoundingClientRect();
            if (r.width < 1) continue;
            sctx.fillText(m[0], r.left * k, (r.top + r.height / 2 + size * 0.36) * k);
          }
        }
      }
      engine.setShadow(shadow);
    };

    // ---- the visitor's hand -------------------------------------------------
    let px = -1;
    let py = -1;
    const onMove = (e: PointerEvent) => {
      const x = e.clientX;
      const y = e.clientY;
      if (px >= 0 && e.pointerType === "mouse") {
        const dist = Math.hypot(x - px, y - py) / engine.height;
        engine.drop(x, y, Math.min(0.004 + dist * 0.35, 0.035), engine.height * 0.03);
        engine.clear(x, y, Math.min(0.06 + dist * 2.4, 0.32), engine.height * 0.08);
        if (dist > 0.01) world.stir = { x, y, age: 0 };
      }
      px = x;
      py = y;
    };
    const onDown = (e: PointerEvent) => {
      // Dived in, people tap to look at someone: ripple less, so they can.
      engine.drop(e.clientX, e.clientY, dive.on ? 0.045 : 0.12, engine.height * 0.04);
      engine.clear(e.clientX, e.clientY, 0.9, engine.height * 0.1);
      world.stir = { x: e.clientX, y: e.clientY, age: 0 };
    };
    const onLeave = () => {
      px = -1;
    };
    if (!still) {
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("pointerdown", onDown, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
      water.register({
        drop: (x, y, s, r) => engine.drop(x, y, s, r ?? engine.height * 0.04),
        clear: (x, y, a, r) => engine.clear(x, y, a, r ?? engine.height * 0.08),
      });
    }

    // ---- meeting the animals --------------------------------------------------
    const seen = () => inView(animals, pod, floor, scrollRef.current * PARALLAX, engine.width, engine.height, smooth(0.55, 1, dayRef.current));
    // Whoever was under the finger as it came down: they may have darted since.
    let press: { tap: Tap | null; x: number; y: number; id: number } | null = null;
    const onPress = (e: PointerEvent) => {
      press = null;
      if (!e.isPrimary || e.button || (e.target as Element).closest?.("a, button, input, label, select, textarea, pre, [data-no-tap]")) return;
      const who = touched(seen(), e.clientX, e.clientY);
      const tap = who && { kind: who.kind, ...spotOf(who) };
      // A mouse means it at once. A finger may be about to scroll: wait and see.
      if (e.pointerType === "mouse") {
        if (tap) life.tapped(tap);
      } else press = { tap, x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const onRelease = (e: PointerEvent) => {
      if (press?.tap && press.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 12) life.tapped(press.tap);
      press = null;
    };
    const onCancel = () => {
      press = null;
    };
    window.addEventListener("pointerdown", onPress, { passive: true });
    window.addEventListener("pointerup", onRelease, { passive: true });
    window.addEventListener("pointercancel", onCancel, { passive: true });

    // A picture can only be copied straight after a frame is drawn.
    let wanted: ((c: HTMLCanvasElement) => void)[] = [];
    const develop = () => {
      if (!wanted.length) return;
      const copy = document.createElement("canvas");
      [copy.width, copy.height] = [canvas.width, canvas.height];
      copy.getContext("2d")!.drawImage(canvas, 0, 0);
      wanted.forEach((give) => give(copy));
      wanted = [];
    };
    const sea: NonNullable<typeof life.sea> = {
      residents: () => [...new Set(["dolphin" as const, ...animals.map((f) => f.kind), ...(floor?.dwellers ?? []).map((d) => d.kind)])],
      nearest: (kind) => {
        const who = nearestOf(seen(), kind, engine.width, engine.height)?.who;
        return who
          ? () => {
              const now = seen().find((s) => s.who === who);
              return now ? spotOf(now) : null;
            }
          : null;
      },
      snap: () =>
        new Promise((give) => {
          wanted.push(give);
          maskDirty = true;
        }),
      refresh: () => {
        maskDirty = true;
      },
    };

    // ---- at rest: a drop now and then ----------------------------------------
    let nextRain = 0.3;
    const rain = () => {
      nextRain -= STEP;
      if (nextRain <= 0) {
        nextRain = 0.45 + Math.random() * 0.6;
        engine.drop(Math.random() * engine.width, Math.random() * engine.height, 0.018 + Math.random() * 0.014, engine.height * 0.011);
      }
    };

    // ---- the one clock -------------------------------------------------------
    let lastY = scrollRef.current;
    let lastPaint = "";
    const tick =({ delta }: { delta: number }) => {
      if (document.hidden) return;
      // Turned to or from a phone's width: a pod that fits, once nobody's in the air.
      if (pod.dolphins.length !== podSize(engine.width) && !leaping(pod)) {
        pod = newPod();
        engine.setPod(pod.dolphins);
        maskDirty = true;
      }
      const dt = Math.min(delta / 1000, 0.1);
      const y = scrollRef.current;
      const dy = y - lastY;
      lastY = y;

      if (still) {
        // One still frame, repainted only when the scroll moves the light.
        const day = (dayRef.current = targetDay(y));
        applyDay(day);
        const key = `${Math.round(y)}|${day.toFixed(3)}|${engine.width}x${engine.height}`;
        if (key === lastPaint && !maskDirty) return;
        lastPaint = key;
        readTextBoxes();
        drawShadows();
        maskDirty = false;
        showAnimals(day);
        engine.setBoat(placeBoat(0));
        engine.render({ time, day, warm: warmAt(day), scroll: y, water: waterAt(day), light: lightAt(day) });
        develop();
        return;
      }

      if (dy) {
        scrollBy(animals, dy * (1 - PARALLAX) * 0.6, engine.height);
        scrollPod(pod, dy * SURFACE);
        scrollSpray(spray, dy * SURFACE);
        engine.scrollFoam(dy * SURFACE);
      }
      pace += (Math.abs(dy) / Math.max(dt, 0.001) - pace) * (1 - Math.exp(-dt / 0.12));
      podWorld.scrolling = pace > 400;
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < 3) {
        rain();
        engine.step();
        time += STEP;
        world.t = time;
        if (world.stir) world.stir.age += STEP;
        if (world.gather) {
          world.gather.age += STEP;
          followScroll(world.gather);
        }
        swim(animals, world, STEP);
        wake();
        swimPod();
        liveOnFloor();
        acc -= STEP;
        steps++;
      }
      if (steps === 3) acc = 0;
      if (maskDirty || y !== lastMaskScroll || Math.round(time * 60) % 4 === 0) {
        readTextBoxes();
        drawShadows();
        lastMaskScroll = y;
        maskDirty = false;
      }
      const day = (dayRef.current = easeDay(dayRef.current, targetDay(y), dt));
      applyDay(day);
      showAnimals(day);
      engine.setBoat(placeBoat(dt));
      engine.render({ time, day, warm: warmAt(day), scroll: y, water: waterAt(day), light: lightAt(day) });
      develop();
    };

    // Warm the water up before anyone sees it.
    for (let i = 0; i < 8; i++) engine.drop(engine.width * (0.1 + 0.8 * Math.random()), engine.height * (0.1 + 0.8 * Math.random()), 0.05, engine.height * 0.03);
    for (let i = 0; i < 90; i++) engine.step();

    // The first drop lands under the headline.
    const intro = still
      ? 0
      : window.setTimeout(() => {
          const h1 = document.querySelector("h1");
          if (!h1 || window.scrollY > 100) return;
          const r = h1.getBoundingClientRect();
          engine.drop(r.left + r.width * 0.4, r.top + r.height * 0.55, 0.45, engine.height * 0.06);
          engine.clear(r.left + r.width * 0.4, r.top + r.height * 0.55, 0.6, engine.height * 0.2);
        }, 150);

    let resizeTimer = 0;
    const onResize = () => {
      engine.resize();
      world.W = engine.width;
      world.H = engine.height;
      podWorld.W = engine.width;
      podWorld.H = engine.height;
      maskDirty = true;
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (disposed) return;
        paintBed();
        if (Math.abs(animals.length - cast(engine.width, engine.height).length) > 2) animals = newCast();
        maskDirty = true;
      }, 200);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(canvas);
    // The page grows as fonts and images load: the seabed must reach its end.
    let bedTimer = 0;
    const pageRo = new ResizeObserver(() => {
      window.clearTimeout(bedTimer);
      bedTimer = window.setTimeout(() => {
        if (disposed) return;
        paintBed();
        maskDirty = true;
      }, 250);
    });
    pageRo.observe(document.body);

    const onLost = (e: Event) => {
      e.preventDefault();
      cancelFrame(tick);
      // From here the page's colours follow the scroll directly.
      easingRef.current = false;
      setLive(false);
      dive.set(false);
      life.register(null);
    };
    canvas.addEventListener("webglcontextlost", onLost);

    dayRef.current = targetDay(window.scrollY);
    easingRef.current = true;
    frame.update(tick, true);
    setLive(true);
    life.register(sea);

    return () => {
      disposed = true;
      cancelFrame(tick);
      window.clearTimeout(intro);
      window.clearTimeout(resizeTimer);
      window.clearTimeout(bedTimer);
      ro.disconnect();
      pageRo.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("webglcontextlost", onLost);
      window.removeEventListener("pointerdown", onPress);
      window.removeEventListener("pointerup", onRelease);
      window.removeEventListener("pointercancel", onCancel);
      water.register(null);
      life.register(null);
      easingRef.current = false;
      engine.dispose();
      setLive(false);
    };
  }, [reduced]);

  return (
    <div aria-hidden className="water-stage pointer-events-none fixed inset-0 -z-10">
      <div className="water-still absolute inset-0" />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block h-full w-full transition-opacity duration-700"
        style={{ opacity: live ? 1 : 0 }}
      />
    </div>
  );
}
