"use client";

import { useEffect, useRef, useState } from "react";
import { cancelFrame, frame } from "motion/react";
import { useLenis } from "lenis/react";
import { useReducedMotion } from "@/lib/use-media-query";
import { createWater, type WaterEngine } from "@/lib/water/engine";
import { drawHeroFloor } from "@/lib/water/floor";
import { easeDay, haloAt, lightAt, scrollToDay, scrollToDepth, toHex, toneAt, waterAt } from "@/lib/water/day";
import { water } from "@/lib/water/bus";

const STEP = 1 / 60;

/** The day the page's scroll asks for. */
function targetDay(y: number) {
  const root = document.documentElement;
  const vh = window.innerHeight;
  return scrollToDay(y, vh, Math.max(root.scrollHeight - vh, 1));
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

export function WaterStage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scrollRef = useRef(0);
  const reduced = useReducedMotion();
  const [live, setLive] = useState(false);

  // The day runs with or without the water.
  // The shown day eases toward the scrolled one on the water's clock. Without
  // the water (reduced motion), it follows the scroll directly.
  const dayRef = useRef(0);
  const easingRef = useRef(false);
  useLenis(({ scroll }) => {
    scrollRef.current = scroll;
    if (!easingRef.current) applyDay((dayRef.current = targetDay(scroll)));
  });
  useEffect(() => {
    scrollRef.current = window.scrollY;
    applyDay((dayRef.current = targetDay(window.scrollY)));
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reduced) return;
    const phone = window.matchMedia("(max-width: 767px), (pointer: coarse)").matches;
    const engine: WaterEngine | null = createWater(canvas, { grid: phone ? 256 : 512, maxDpr: phone ? 1.25 : 1.5 });
    if (!engine) return;
    engine.resize();

    let disposed = false;
    let time = 4.2;
    let acc = 0;

    // ---- the floor ---------------------------------------------------------
    const drawFloor = () => {
      const mono = getComputedStyle(document.documentElement).getPropertyValue("--font-geist-mono").trim();
      const { canvas: floor, size } = drawHeroFloor(engine.width, engine.height, mono || undefined);
      engine.setFloor(floor, size);
    };
    document.fonts.ready.then(() => !disposed && drawFloor());

    // ---- shadows of what floats --------------------------------------------
    const shadow = document.createElement("canvas");
    const sctx = shadow.getContext("2d")!;
    let shadowDirty = true;
    let lastShadowScroll = -1;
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
      for (const el of document.querySelectorAll<HTMLElement>("[data-float]")) {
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
      }
      px = x;
      py = y;
    };
    const onDown = (e: PointerEvent) => {
      engine.drop(e.clientX, e.clientY, 0.12, engine.height * 0.04);
      engine.clear(e.clientX, e.clientY, 0.9, engine.height * 0.1);
    };
    const onLeave = () => {
      px = -1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);

    water.register({
      drop: (x, y, s, r) => engine.drop(x, y, s, r ?? engine.height * 0.04),
      clear: (x, y, a, r) => engine.clear(x, y, a, r ?? engine.height * 0.08),
    });

    // ---- at rest -----------------------------------------------------------
    // A drop now and then, and a slow current that keeps uncovering a little
    // of the drawing, so the water is never dead and the floor hints at itself.
    let nextRain = 0.3;
    const idle = () => {
      nextRain -= STEP;
      if (nextRain <= 0) {
        nextRain = 0.45 + Math.random() * 0.6;
        engine.drop(Math.random() * engine.width, Math.random() * engine.height, 0.018 + Math.random() * 0.014, engine.height * 0.011);
      }
      if (scrollRef.current < engine.height) {
        const wide = engine.width >= 900;
        const cx = wide ? engine.width * 0.73 : engine.width * 0.5;
        const cy = wide ? engine.height * 0.52 : engine.height * 0.77;
        const rx = wide ? engine.width * 0.17 : engine.width * 0.36;
        const ry = wide ? engine.height * 0.3 : engine.height * 0.14;
        engine.clear(cx + rx * Math.sin(time * 0.23), cy + ry * Math.sin(time * 0.31 + 1), 0.0045, engine.height * 0.09);
      }
    };

    // ---- the one clock -------------------------------------------------------
    const tick = ({ delta }: { delta: number }) => {
      if (document.hidden) return;
      const dt = Math.min(delta / 1000, 0.1);
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < 3) {
        idle();
        engine.step();
        time += STEP;
        acc -= STEP;
        steps++;
      }
      if (steps === 3) acc = 0;
      const y = scrollRef.current;
      if (shadowDirty || y !== lastShadowScroll || Math.round(time * 60) % 4 === 0) {
        drawShadows();
        lastShadowScroll = y;
        shadowDirty = false;
      }
      const day = (dayRef.current = easeDay(dayRef.current, targetDay(y), dt));
      applyDay(day);
      const depth = scrollToDepth(y, engine.height);
      engine.render({ time, day, depth, scroll: y, water: waterAt(day), light: lightAt(day) });
    };

    // Warm the water up before anyone sees it.
    for (let i = 0; i < 8; i++) engine.drop(engine.width * (0.1 + 0.8 * Math.random()), engine.height * (0.1 + 0.8 * Math.random()), 0.05, engine.height * 0.03);
    for (let i = 0; i < 90; i++) engine.step();

    // The first drop lands under the headline.
    const intro = window.setTimeout(() => {
      const h1 = document.querySelector("h1");
      if (!h1 || window.scrollY > 100) return;
      const r = h1.getBoundingClientRect();
      engine.drop(r.left + r.width * 0.4, r.top + r.height * 0.55, 0.45, engine.height * 0.06);
      engine.clear(r.left + r.width * 0.4, r.top + r.height * 0.55, 0.6, engine.height * 0.2);
    }, 150);

    let resizeTimer = 0;
    const onResize = () => {
      engine.resize();
      shadowDirty = true;
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(drawFloor, 150);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(canvas);

    const onLost = (e: Event) => {
      e.preventDefault();
      cancelFrame(tick);
      setLive(false);
    };
    canvas.addEventListener("webglcontextlost", onLost);

    dayRef.current = targetDay(window.scrollY);
    easingRef.current = true;
    frame.update(tick, true);
    setLive(true);

    return () => {
      disposed = true;
      cancelFrame(tick);
      window.clearTimeout(intro);
      window.clearTimeout(resizeTimer);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("webglcontextlost", onLost);
      water.register(null);
      easingRef.current = false;
      engine.dispose();
      setLive(false);
    };
  }, [reduced]);

  return (
    <div aria-hidden className="water-stage pointer-events-none fixed inset-0 -z-10">
      <div className="water-still absolute inset-0" />
      {!reduced && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 block h-full w-full transition-opacity duration-700"
          style={{ opacity: live ? 1 : 0 }}
        />
      )}
    </div>
  );
}
