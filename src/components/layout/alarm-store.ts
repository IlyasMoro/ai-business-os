"use client";

import { useSyncExternalStore } from "react";
import type { Alarm } from "@/lib/alarms";

/* A member's own reminders, what they have ticked off and whether the clock
   makes a sound. Kept in this browser, per member, so a shared computer
   doesn't mix them up. Other open tabs follow along. */

export type AlarmStore = { own: Alarm[]; done: { id: string; on: number }[]; sound: boolean };
const EMPTY: AlarmStore = { own: [], done: [], sound: true };
const key = (who: string) => `aibos-alarms:${who}`;
const cache = new Map<string, { text: string | null; store: AlarmStore }>();
const listeners = new Set<() => void>();

function read(who: string): AlarmStore {
  const old = cache.get(who);
  let text: string | null;
  try {
    text = window.localStorage.getItem(key(who));
  } catch {
    return old?.store ?? EMPTY; // Storage refused: it lasts as long as the page.
  }
  if (old && old.text === text) return old.store;
  let store = EMPTY;
  try {
    const v = text ? JSON.parse(text) : null;
    if (v && Array.isArray(v.own) && Array.isArray(v.done)) store = { own: v.own, done: v.done, sound: v.sound !== false };
  } catch {
    // Not readable: start clean.
  }
  cache.set(who, { text, store });
  return store;
}

export function changeAlarms(who: string, change: (s: AlarmStore) => AlarmStore) {
  const next = change(read(who));
  // Two days is longer than anything can still ring.
  const old = Date.now() - 2 * 86_400_000;
  const store = { ...next, own: next.own.filter((a) => a.at > old), done: next.done.filter((d) => d.on > old) };
  const text = JSON.stringify(store);
  let kept: string | null = text;
  try {
    window.localStorage.setItem(key(who), text);
  } catch {
    kept = null;
  }
  cache.set(who, { text: kept, store });
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  window.addEventListener("storage", l);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", l);
  };
}

export const useAlarms = (who: string) => useSyncExternalStore(subscribe, () => read(who), () => EMPTY);

let audio: AudioContext | null = null;

/** Two soft notes, made here so there is no sound file to load. The browser
 * only allows it once the page has been clicked. */
export function chime() {
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    void ctx.resume().then(() => {
      [659.25, 880, 659.25, 880].forEach((hz, i) => {
        const at = ctx.currentTime + i * 0.24;
        const note = ctx.createOscillator();
        const gain = ctx.createGain();
        note.type = "sine";
        note.frequency.value = hz;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.22, at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.42);
        note.connect(gain).connect(ctx.destination);
        note.start(at);
        note.stop(at + 0.45);
      });
    });
  } catch {
    // No sound on this device: the alarm still shows.
  }
}
