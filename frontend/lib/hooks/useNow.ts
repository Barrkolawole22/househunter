"use client";

import { useSyncExternalStore } from "react";

/**
 * The current time, as a value React can render with. Calling Date.now() straight
 * in a component body makes rendering impure (two renders can disagree), which is
 * what the "Cannot call impure function during render" lint errors were about. It
 * also meant "has this slot passed?" only updated when something else re-rendered.
 * One shared clock ticks every 30 seconds for every component using it.
 */
const TICK_MS = 30_000;
let now = Date.now();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach((l) => l());
    }, TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const getSnapshot = () => now;

export function useNow(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
