"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { useReducedMotion } from "@/lib/use-media-query";
import { socialLinks } from "@/lib/projects";
import { water } from "@/lib/water/bus";

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * The surface. Everything here floats: it surfaces after the first drop,
 * bobs once and settles, and casts a shadow onto the floor below
 * (`data-float`). On the floor, under the water, is the build.
 */
export function Hero() {
  const reduced = useReducedMotion();

  const surface = (delay: number, big = false) =>
    reduced
      ? { initial: false as const, animate: { opacity: 1, y: 0, filter: "blur(0px)" }, transition: { duration: 0 } }
      : {
          // Starts faint and blurred, as if under the water, never invisible:
          // the headline is the largest paint and should count from frame one.
          initial: { opacity: 0.35, y: big ? 26 : 14, filter: `blur(${big ? 10 : 6}px)` },
          animate: { opacity: 1, y: [big ? 26 : 14, -3, 0], filter: "blur(0px)" },
          // Only the rise has keyframes (surface, bob once, settle); the fade
          // and the blur clear in one straight pass alongside it.
          transition: {
            delay,
            duration: big ? 1.4 : 1.1,
            ease: EASE,
            y: { delay, duration: big ? 1.4 : 1.1, ease: "easeOut", times: [0, 0.65, 1] },
          },
        };

  const ripple = (e: React.PointerEvent<HTMLElement>) => water.rippleFrom(e.currentTarget);

  return (
    <section
      aria-labelledby="hero-title"
      className="relative mx-auto grid min-h-[calc(100svh-5rem)] max-w-7xl grid-cols-12 content-center gap-x-6 px-6 pt-10 pb-[48svh] sm:px-10 md:pb-16"
    >
      <div className="col-span-12 flex flex-col md:col-span-7 lg:col-span-6">
        <motion.p data-float className="mb-5 text-lg text-muted" {...surface(0.25)}>
          I&rsquo;m Nidesh Kaarthik.
        </motion.p>

        <h1
          id="hero-title"
          data-float
          className="font-display text-[clamp(3.4rem,10.5vw,8.75rem)] leading-[0.9] font-medium tracking-[-0.045em] text-ink"
        >
          {[["Founder"], ["who", "builds."]].map((line, li) => (
            <span key={li} className="block">
              {line.map((word, wi) => (
                <span key={word}>
                  {wi > 0 && " "}
                  <motion.span className="inline-block" {...surface(0.35 + (li + wi) * 0.06, true)}>
                    {word}
                  </motion.span>
                </span>
              ))}
              {li === 0 && " "}
            </span>
          ))}
        </h1>

        <motion.p data-float className="mt-8 max-w-[34ch] text-lg leading-relaxed text-ink sm:text-xl" {...surface(0.6)}>
          I design and ship AI products end to end, from agent architecture to the pitch deck. Currently
          building CSN and Flavoland.
        </motion.p>

        <motion.div className="mt-10 flex flex-wrap items-center gap-3" {...surface(0.72)}>
          <a
            href={socialLinks.bookACall}
            data-float="solid"
            onPointerEnter={ripple}
            onPointerDown={ripple}
            className="float-btn inline-flex min-h-12 items-center rounded-full bg-accent px-7 text-base font-medium text-on-accent"
          >
            Book a call
          </a>
          <a
            href={socialLinks.email}
            data-float="solid"
            onPointerEnter={ripple}
            onPointerDown={ripple}
            className="float-btn inline-flex min-h-12 items-center rounded-full border border-ink/35 bg-panel px-7 text-base font-medium text-ink hover:border-ink"
          >
            Email me
          </a>
        </motion.div>

        <motion.ul className="mt-8 flex gap-6 text-sm text-muted" {...surface(0.84)}>
          {[
            ["LinkedIn", socialLinks.linkedin],
            ["GitHub", socialLinks.github],
            ["Instagram", socialLinks.instagram],
          ].map(([label, href]) => (
            <li key={label}>
              <a
                href={href}
                className="inline-block py-1 underline decoration-ink/25 underline-offset-4 transition-colors hover:text-ink hover:decoration-ink"
              >
                {label}
              </a>
            </li>
          ))}
        </motion.ul>
      </div>

      {/* What's on the floor, said plainly for anyone who can't stir it. */}
      <motion.aside
        aria-label="Under the surface"
        className="absolute right-6 bottom-6 left-6 text-sm text-muted sm:right-10 sm:left-auto sm:max-w-[30ch] md:bottom-10"
        {...surface(1.1)}
      >
        <p>
          <span className="text-ink">Under the surface: </span>
          how AgentNegotiate lets two AI agents close a deal inside hard limits.{" "}
          <span className="hidden [@media(hover:hover)]:inline">Stir the water to read it.</span>
          <span className="[@media(hover:hover)]:hidden">Touch the water to read it.</span>
        </p>
        <Link
          href="/work/agentnegotiate"
          onPointerEnter={ripple}
          className="mt-1 inline-block py-1 text-ink underline decoration-ink/40 underline-offset-4 transition-[text-decoration-color] hover:decoration-ink"
        >
          Read the case study
        </Link>
      </motion.aside>
    </section>
  );
}
