"use client";

import { useSyncExternalStore } from "react";
import { GUIDE } from "@/lib/sea/guide";
import type { Creature } from "@/lib/sea/hit";
import { life } from "@/lib/water/bus";

/** Dive mode: whether the page has stepped aside, and who has been met. */

const KEY = "reef-found";
const NOBODY: readonly Creature[] = [];
const heard = new Set<() => void>();
const tell = () => heard.forEach((f) => f());
const listen = (f: () => void) => {
  heard.add(f);
  return () => void heard.delete(f);
};

let diving = false;
let found: readonly Creature[] | null = null;

const readFound = () => {
  if (found) return found;
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    found = Array.isArray(kept) ? kept.filter((k): k is Creature => typeof k === "string" && Object.hasOwn(GUIDE, k)) : NOBODY;
  } catch {
    found = NOBODY;
  }
  return found;
};

export const dive = {
  get on() {
    return diving;
  },
  set(next: boolean) {
    if (next === diving) return;
    diving = next;
    document.documentElement.toggleAttribute("data-dive", next);
    life.sea?.refresh();
    tell();
  },
  meet(kind: Creature) {
    if (readFound().includes(kind)) return;
    found = [...readFound(), kind];
    try {
      localStorage.setItem(KEY, JSON.stringify(found));
    } catch {
      // Private browsing: it lasts as long as the page does.
    }
    tell();
  },
};

export const useDiving = () => useSyncExternalStore(listen, () => diving, () => false);
export const useFound = () => useSyncExternalStore(listen, readFound, () => NOBODY);
export const useSea = () => useSyncExternalStore(life.onReady, () => life.sea, () => null);
