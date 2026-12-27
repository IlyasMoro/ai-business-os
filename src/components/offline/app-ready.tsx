"use client";

import { useEffect, useSyncExternalStore } from "react";

/** Makes AIBOS installable and gives it an answer when the internet is gone. */
export function AppReady() {
  useEffect(() => {
    // Only the real, built program: in development its files change all the time.
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

/** On the sign in page: what was kept for the last person goes. */
export function ForgetPages() {
  useEffect(() => {
    void navigator.serviceWorker?.getRegistration().then((r) => r?.active?.postMessage({ type: "forget" }));
  }, []);
  return null;
}

/** Keeps this page, so it opens without internet too. */
export function KeepPage() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let gone = false;
    const timer = window.setTimeout(async () => {
      // The part that reads barcodes only loads with the camera; fetch it now.
      if (location.pathname.endsWith("/scan")) await import("@zxing/browser").catch(() => {});
      const ready = await navigator.serviceWorker.ready;
      if (gone) return;
      const files = performance.getEntriesByType("resource").map((r) => r.name).filter((n) => n.includes("/_next/static/"));
      ready.active?.postMessage({ type: "keep", path: location.pathname, files: [...new Set(files)] });
    }, 1500);
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, []);
  return null;
}

const listen = (change: () => void) => {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
};
export const useOnline = () => useSyncExternalStore(listen, () => navigator.onLine, () => true);

/** A quiet line while there is no connection. */
export function OfflineLine({ children }: { children: React.ReactNode }) {
  if (useOnline()) return null;
  return (
    <p role="status" className="mb-4 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-300 light:text-amber-800">
      {children}
    </p>
  );
}
