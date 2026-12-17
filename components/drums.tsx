"use client";

import { SoundButton } from "@/components/sound-button";
import { useSea } from "@/lib/dive";
import { useSound } from "@/lib/sound/sound";

/** The Drums card's way in: the animals behind the page are the kit. */
export function Drums() {
  const sea = useSea();
  const on = useSound();
  // Without the sea there's nothing to tap.
  if (!sea) return null;
  return (
    <div>
      <SoundButton />
      <p aria-live="polite" className="mt-3 text-sm text-fog">
        {on ? "Now tap anything that swims." : "Then tap anything that swims."}
      </p>
    </div>
  );
}
