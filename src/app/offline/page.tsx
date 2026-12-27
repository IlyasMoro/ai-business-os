import type { Metadata } from "next";
import { Retry } from "./retry";

export const metadata: Metadata = { title: "No internet", robots: { index: false } };

/** Kept on the device and shown when a page can't be fetched. */
export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="AIBOS" width={72} height={72} className="rounded-2xl" />
      <h1 className="mt-6 text-2xl font-semibold text-slate-50 light:text-slate-900">No internet</h1>
      <p className="mt-2 max-w-sm text-sm text-slate-400 light:text-slate-600">This page needs a connection. Scanning and deliveries you opened before still work, and keep your work until you are back online.</p>
      <Retry />
    </main>
  );
}
