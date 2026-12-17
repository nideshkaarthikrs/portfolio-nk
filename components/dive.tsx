"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { cancelFrame, frame } from "motion/react";
import { SoundButton } from "@/components/sound-button";
import { dive, useDiving, useFound, useSea } from "@/lib/dive";
import { handOver, postcard } from "@/lib/postcard";
import { socialLinks } from "@/lib/projects";
import { GUIDE } from "@/lib/sea/guide";
import type { Creature, Spot } from "@/lib/sea/hit";
import { sound } from "@/lib/sound/sound";
import { life, water } from "@/lib/water/bus";

const ASIDE = "main, footer, .nav-float, a[href='#main']";
const ORDER = Object.keys(GUIDE) as Creature[];

/** The page steps aside and the visitor is left with the sea. */
export function Dive() {
  const diving = useDiving();
  const path = usePathname();
  // Back or forward to another page brings the page back too.
  useEffect(() => () => dive.set(false), [path]);
  return diving ? <Underwater /> : null;
}

type Note = { id: number; title?: string; text: string; at?: Spot };

function Underwater() {
  const sea = useSea();
  const found = useFound();
  const [listed, setListed] = useState(false);
  const [note, setNote] = useState<Note>({ id: 0, text: "Tap an animal to meet it. Scroll to go deeper." });
  const [follow, setFollow] = useState<(() => Spot | null) | null>(null);
  const [busy, setBusy] = useState(false);
  const backRef = useRef<HTMLButtonElement>(null);

  const here = sea ? sea.residents() : [];
  const kinds = ORDER.filter((k) => here.includes(k));
  const met = kinds.filter((k) => found.includes(k)).length;
  const all = kinds.length > 0 && met === kinds.length;

  const say = (next: Omit<Note, "id">) => setNote((n) => ({ ...next, id: n.id + 1 }));

  // The page leaves the tab order and the screen reader too, and comes back.
  useEffect(() => {
    const aside = [...document.querySelectorAll<HTMLElement>(ASIDE)];
    aside.forEach((el) => (el.inert = true));
    backRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dive.set(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      aside.forEach((el) => (el.inert = false));
      document.getElementById("dive-in")?.focus({ preventScroll: true });
    };
  }, []);

  useEffect(
    () =>
      life.onTap((t) => {
        dive.meet(t.kind);
        setFollow(null);
        say({ title: GUIDE[t.kind].name, text: GUIDE[t.kind].fact, at: t });
      }),
    [],
  );

  // What's said about an animal goes once there's been time to read it.
  useEffect(() => {
    if (!note.text || !note.id) return;
    const timer = window.setTimeout(() => setNote((n) => ({ id: n.id, text: "" })), 5500);
    return () => window.clearTimeout(timer);
  }, [note]);

  const point = (kind: Creature, byKey: boolean) => {
    const keep = sea?.nearest(kind);
    const at = keep?.();
    sound.play(kind, at ?? undefined);
    if (!keep || !at) {
      setFollow(null);
      say({ title: GUIDE[kind].name, text: "None in view. Scroll a little, then try again." });
      return;
    }
    setFollow(() => keep);
    water.drop(at.x, at.y, 0.06);
    // A keyboard can't reach into the water, so pointing one out is meeting it.
    if (byKey) dive.meet(kind);
    if (byKey || found.includes(kind)) say({ title: GUIDE[kind].name, text: GUIDE[kind].fact, at });
    else say({ text: "There. Tap it to meet it.", at });
    // On a small screen the list would be in front of it.
    if (window.innerWidth < 768 && !byKey) setListed(false);
  };

  const takePicture = async () => {
    if (!sea || busy) return;
    setBusy(true);
    try {
      await handOver(await postcard(await sea.snap(), `${met} of ${kinds.length} animals found.`));
    } catch {
      say({ text: "That picture didn't come out. Please try again." });
    }
    setBusy(false);
  };

  const button = "ghost-btn min-h-11 rounded-full px-4 text-sm font-medium text-ink sm:px-5";

  return (
    <section aria-label="Exploring the reef">
      {follow && <Ring key={`ring-${note.id}`} follow={follow} onLost={() => setFollow(null)} />}
      <Caption key={`note-${note.id}`} note={note} raised={listed} />
      <p aria-live="polite" className="sr-only">
        {[note.title, note.text].filter(Boolean).join(". ")}
      </p>

      <div className="surface-in pointer-events-none fixed inset-x-0 bottom-0 z-50 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8 sm:pb-7">
        {listed && (
          <div
            id="reef-list"
            data-no-tap
            data-lenis-prevent
            className="surface-in pointer-events-auto mb-5 max-h-[52svh] max-w-3xl overflow-y-auto overscroll-contain"
          >
            <p className="mb-3 max-w-[46ch] text-sm text-ink">
              {all ? (
                <>
                  That&rsquo;s everyone. If you&rsquo;re always this thorough,{" "}
                  <a href={socialLinks.bookACall} className="font-medium underline underline-offset-4">
                    let&rsquo;s talk
                  </a>
                  .
                </>
              ) : (
                "Pick a name to see where one is."
              )}
            </p>
            <ul className="grid grid-cols-2 gap-x-6 sm:grid-cols-3 md:grid-cols-4">
              {kinds.map((kind) => (
                <li key={kind}>
                  <button
                    type="button"
                    onClick={(e) => point(kind, e.detail === 0)}
                    className="flex min-h-11 w-full items-center gap-2.5 text-left text-[0.9375rem] text-ink underline-offset-4 hover:underline"
                  >
                    <span
                      aria-hidden
                      className={`h-2.5 w-2.5 shrink-0 rounded-full border-[1.5px] border-ink ${found.includes(kind) ? "bg-ink" : ""}`}
                    />
                    {GUIDE[kind].name}
                    {found.includes(kind) && <span className="sr-only"> (found)</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex items-center gap-2 *:pointer-events-auto sm:gap-3">
          <button type="button" aria-expanded={listed} aria-controls="reef-list" onClick={() => setListed(!listed)} className={button}>
            <span className="tabular-nums">
              {met} of {kinds.length}
            </span>
            <span className="max-[359px]:sr-only"> found</span>
          </button>
          <button type="button" onClick={takePicture} aria-disabled={busy} className={button}>
            <span className="max-sm:sr-only">Take a </span>
            <span className="max-sm:capitalize">picture</span>
          </button>
          <SoundButton words="sm" />
          <button ref={backRef} type="button" onClick={() => dive.set(false)} className={`${button} ml-auto`}>
            Back<span className="max-sm:sr-only"> to the page</span>
          </button>
        </div>
      </div>
    </section>
  );
}

/** What's being said: beside the animal it's about, or low in the middle. */
function Caption({ note, raised }: { note: Note; raised: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { at } = note;
  // Keep all of it on screen, clear of the animal and of the controls.
  useEffect(() => {
    const el = ref.current;
    if (!el || !at) return;
    const { offsetWidth: w, offsetHeight: h } = el;
    const list = document.getElementById("reef-list")?.getBoundingClientRect();
    const floor = (list ? list.top : window.innerHeight - 80) - 16 - h;
    const x = Math.min(Math.max(at.x - w / 2, 16), window.innerWidth - w - 16);
    const below = at.y + Math.min(at.r, 90) + 14;
    const y = below < floor ? below : Math.max(Math.min(at.y - Math.min(at.r, 90) - 14 - h, floor), 16);
    el.style.transform = `translate(${x}px, ${y}px)`;
  }, [at, raised]);
  if (!note.text) return null;
  return (
    <div
      ref={ref}
      aria-hidden
      className={`pointer-events-none fixed z-40 w-max max-w-[min(20rem,calc(100vw-2rem))] text-center ${
        at ? "top-0 left-0" : `inset-x-0 mx-auto ${raised ? "top-24" : "bottom-28"}`
      }`}
    >
      <div className="surface-in">
        {note.title && <p className="font-display text-2xl text-ink">{note.title}</p>}
        <p className="mt-1 text-base text-balance text-ink">{note.text}</p>
      </div>
    </div>
  );
}

/** Goes round one animal for a few seconds, wherever it swims. */
function Ring({ follow, onLost }: { follow: () => Spot | null; onLost: () => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  const lost = useRef(onLost);
  useEffect(() => {
    lost.current = onLost;
  });
  useEffect(() => {
    const step = () => {
      const s = follow(), el = ref.current;
      if (!el) return;
      if (!s) return lost.current();
      el.style.width = el.style.height = `${s.r * 2}px`;
      el.style.transform = `translate(${s.x - s.r}px, ${s.y - s.r}px)`;
    };
    frame.render(step, true);
    const timer = window.setTimeout(() => lost.current(), 5500);
    return () => {
      cancelFrame(step);
      window.clearTimeout(timer);
    };
  }, [follow]);
  return <span ref={ref} aria-hidden className="ghost-btn pointer-events-none fixed top-0 left-0 z-30 rounded-full" />;
}
