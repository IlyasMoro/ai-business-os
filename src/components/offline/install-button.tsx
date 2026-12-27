"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui-dark/button";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let offer: InstallEvent | null = null;
const watchers = new Set<() => void>();
const changed = () => watchers.forEach((w) => w());
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    offer = e as InstallEvent;
    changed();
  });
  window.addEventListener("appinstalled", () => {
    offer = null;
    changed();
  });
}
const watch = (w: () => void) => {
  watchers.add(w);
  return () => void watchers.delete(w);
};
const how = (): "installed" | "button" | "iphone" | "menu" =>
  matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone ? "installed" : offer ? "button" : /iPhone|iPad/.test(navigator.userAgent) ? "iphone" : "menu";

/** Puts AIBOS on the home screen, or says how on phones that don't allow a button. */
export function InstallApp() {
  const way = useSyncExternalStore(watch, how, () => "menu" as const);
  const [busy, setBusy] = useState(false);
  if (way === "installed") return <p className="text-sm text-emerald-300 light:text-emerald-700">You are using the app.</p>;
  if (way === "button")
    return (
      <Button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await offer?.prompt();
          await offer?.userChoice;
          offer = null;
          setBusy(false);
          changed();
        }}
      >
        Install AIBOS
      </Button>
    );
  return <p className="text-sm text-slate-400 light:text-slate-600">{way === "iphone" ? "In Safari, tap the Share button, then Add to Home Screen." : "On your phone, open AIBOS in Chrome, tap the three dots, then Add to Home screen."}</p>;
}
