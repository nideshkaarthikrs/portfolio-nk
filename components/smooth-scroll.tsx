"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cancelFrame, frame } from "motion/react";
import { ReactLenis, type LenisRef } from "lenis/react";
import { useReducedMotion } from "@/lib/use-media-query";

/**
 * Lenis, stepped from motion's frame loop: the site runs on one clock, so the
 * scroll and the water never disagree about which frame it is.
 */
export function SmoothScroll({ children }: { children: ReactNode }) {
  const reducedMotion = useReducedMotion();
  const lenisRef = useRef<LenisRef>(null);

  useEffect(() => {
    const update = ({ timestamp }: { timestamp: number }) => lenisRef.current?.lenis?.raf(timestamp);
    frame.update(update, true);
    return () => cancelFrame(update);
  }, []);

  return (
    <ReactLenis
      root
      ref={lenisRef}
      options={{
        autoRaf: false,
        lerp: reducedMotion ? 1 : 0.1,
        smoothWheel: !reducedMotion,
        syncTouch: false,
      }}
    >
      {children}
    </ReactLenis>
  );
}
