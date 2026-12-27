"use client";

import { useEffect, useSyncExternalStore } from "react";

/* What someone scanned stays on the device until it is saved, so a lost
   connection, a dead battery or a closed tab costs nothing. */

const PREFIX = "aibos-draft:";
const never = () => () => {};

function read(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}
export function dropDraft(key: string) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {}
}

/** Writes `value` down whenever it changes; null writes nothing. */
export function useKeepDraft(key: string, value: unknown) {
  const text = value === null ? null : JSON.stringify(value);
  useEffect(() => {
    if (text === null) return;
    try {
      localStorage.setItem(PREFIX + key, text);
    } catch {}
  }, [key, text]);
}

/** What was left from an earlier visit, or null. */
export function useOldDraft<T>(key: string): T | null {
  const text = useSyncExternalStore(never, () => read(key), () => null);
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

type Told = { message: string } | undefined;
export const NO_INTERNET = "No internet. Everything is kept on this device. Press the button again when you are back online.";

/** Sends an action; without internet it says so instead of breaking the page.
 * The draft goes once the server has it. */
export function sendOrKeep<S extends Told>(key: string, action: (state: S, data: FormData) => Promise<S>) {
  return async (state: S, data: FormData): Promise<S> => {
    if (!navigator.onLine) return { message: NO_INTERNET } as S;
    try {
      const result = await action(state, data);
      if (!result?.message) dropDraft(key);
      return result;
    } catch (e) {
      const digest = (e as { digest?: string })?.digest ?? "";
      if (digest.startsWith("NEXT_")) {
        dropDraft(key);
        throw e;
      }
      if (e instanceof TypeError) return { message: NO_INTERNET } as S;
      throw e;
    }
  };
}
