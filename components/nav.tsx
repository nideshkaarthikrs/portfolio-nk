"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLenis } from "lenis/react";
import { SoundButton } from "@/components/sound-button";
import { dive, useSea } from "@/lib/dive";
import { useSoundUsed } from "@/lib/sound/sound";

const links = [
  { id: "work", label: "Work" },
  { id: "client-work", label: "Client work" },
  { id: "ventures", label: "Ventures" },
  { id: "about", label: "About" },
  { id: "contact", label: "Contact" },
];

export function Nav() {
  const progressRef = useRef<HTMLSpanElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const sea = useSea();
  const soundUsed = useSoundUsed();
  const [active, setActive] = useState<string | null>(null);

  // The sea shows through everything, so the nav has no panel to sit on.
  // It steps aside while you scroll down (never covering text) and returns
  // when you scroll up or reach the top.
  useLenis(({ progress, scroll, direction }) => {
    if (progressRef.current) {
      progressRef.current.style.transform = `scaleX(${Number.isFinite(progress) ? progress : 0})`;
    }
    const header = headerRef.current;
    if (!header) return;
    const hide = scroll > 120 && direction === 1;
    const show = scroll <= 120 || direction === -1;
    if (hide && header.dataset.hidden !== "true") header.dataset.hidden = "true";
    else if (show && header.dataset.hidden === "true") header.dataset.hidden = "false";
  });

  useEffect(() => {
    const sections = links
      .map((link) => document.getElementById(link.id))
      .filter((el): el is HTMLElement => el !== null);
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  return (
    <header ref={headerRef} data-hidden="false" className="nav-float sticky top-4 z-50 px-4">
      <nav className="relative mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
        <Link href="/" className="flex items-center gap-2.5 font-display text-lg tracking-[-0.02em] text-ink">
          <span aria-hidden className="h-2 w-2 rounded-full bg-accent" />
          Nidesh Kaarthik
        </Link>
        <ul className="ml-auto hidden items-center gap-6 text-sm text-muted md:flex">
          {links.map((link) => {
            const isActive = active === link.id;
            return (
              <li key={link.id}>
                <Link
                  href={`/#${link.id}`}
                  aria-current={isActive ? "true" : undefined}
                  className={`relative inline-block py-1.5 transition-colors hover:text-bone ${isActive ? "text-bone" : ""}`}
                >
                  {link.label}
                  <span
                    aria-hidden
                    className={`absolute -bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-accent transition-opacity duration-300 ${
                      isActive ? "opacity-100" : "opacity-0"
                    }`}
                  />
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center gap-2 md:ml-7">
          {/* Whoever has turned the sound on can always reach the switch. */}
          {soundUsed && <SoundButton words="never" />}
          {/* Only once there's a sea to dive into; its room is kept meanwhile. */}
          <button
            type="button"
            id="dive-in"
            onClick={() => dive.set(true)}
            className={`ghost-btn min-h-10 rounded-full px-4 text-sm font-medium text-ink ${sea ? "" : "invisible"}`}
          >
            Dive in
          </button>
        </div>
        <span
          ref={progressRef}
          aria-hidden
          className="absolute bottom-0 left-0 h-px w-full origin-left bg-ink/40"
          style={{ transform: "scaleX(0)" }}
        />
      </nav>
    </header>
  );
}
