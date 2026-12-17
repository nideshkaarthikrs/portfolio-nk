"use client";

import { sound, useSound } from "@/lib/sound/sound";

/** Turns the reef's drums on and off. `words` says which sizes show the label beside the speaker. */
export function SoundButton({ words = "always", className = "" }: { words?: "always" | "sm" | "never"; className?: string }) {
  const on = useSound();
  const label = { always: "", sm: "max-sm:sr-only", never: "sr-only" }[words];
  const pad = { always: "px-4", sm: "px-3 sm:px-5", never: "px-2.5" }[words];
  return (
    <button
      type="button"
      onClick={() => sound.set(!on)}
      className={`ghost-btn inline-flex ${words === "never" ? "min-h-10" : "min-h-11"} items-center gap-2 rounded-full text-sm font-medium text-ink ${pad} ${className}`}
    >
      <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 7.8v4.4h2.8L10 15.6V4.4L5.8 7.8Z" fill="currentColor" />
        {on ? <path d="M12.8 7.4a3.8 3.8 0 0 1 0 5.2M15 5.2a6.8 6.8 0 0 1 0 9.6" /> : <path d="m13 8 4 4m0-4-4 4" />}
      </svg>
      <span className={label}>{on ? "Turn off sound" : "Turn on sound"}</span>
    </button>
  );
}
