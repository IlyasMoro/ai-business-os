"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { publicButton, publicField, publicGhostButton, publicLabel } from "@/components/public/customer-shell";
import { useOnline } from "@/components/offline/app-ready";
import { CheckCircle2 } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { SignaturePad } from "./signature-pad";

export type DriverItem = { id: string; name: string; sku: string; quantity: number; unit: string; step: string };
type Fields = Record<string, string>;
type Answer = { ok?: true; error?: string; closed?: boolean };

/* What the customer signed is written on the phone first and only removed
   when AIBOS has it, so no signature is lost where there is no signal. */
const keyOf = (token: string) => `aibos-delivery:${token}`;
const watchers = new Set<() => void>();
function store(token: string, fields: Fields | null) {
  try {
    if (fields) localStorage.setItem(keyOf(token), JSON.stringify(fields));
    else localStorage.removeItem(keyOf(token));
  } catch {}
  watchers.forEach((w) => w());
}
function useWaiting(token: string): string | null {
  return useSyncExternalStore(
    (w) => {
      watchers.add(w);
      return () => void watchers.delete(w);
    },
    () => {
      try {
        return localStorage.getItem(keyOf(token));
      } catch {
        return null;
      }
    },
    () => null
  );
}

/** Null when there is no connection. */
async function send(token: string, fields: Fields): Promise<Answer | null> {
  const body = new FormData();
  body.set("token", token);
  for (const [k, v] of Object.entries(fields)) body.set(k, v);
  try {
    const r = await fetch("/api/deliveries/sign", { method: "POST", body });
    return r.ok ? ((await r.json()) as Answer) : null;
  } catch {
    return null;
  }
}

export function DriverForm({ token, items, start }: { token: string; items: DriverItem[]; start?: () => Promise<void> }) {
  const online = useOnline();
  const waiting = useWaiting(token);
  const [started, setStarted] = useState(!start);
  const [mode, setMode] = useState<"sign" | "fail">("sign");
  const [got, setGot] = useState<Fields>({});
  const [name, setName] = useState("");
  const [remark, setRemark] = useState("");
  const [signature, setSignature] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const less = items.some((i) => Number(got[i.id] ?? i.quantity) < i.quantity);

  const deliver = useCallback(
    async (fields: Fields) => {
      const answer = await send(token, fields);
      if (!answer) return;
      if (answer.ok || answer.closed) {
        store(token, null);
        location.reload();
      } else {
        store(token, null);
        setProblem(answer.error ?? "This did not work. Try again.");
      }
    },
    [token]
  );

  // Tries again by itself: on opening, when the signal is back, and every half minute.
  useEffect(() => {
    if (!waiting) return;
    let running = false;
    const go = async () => {
      if (running) return;
      running = true;
      await deliver(JSON.parse(waiting) as Fields);
      running = false;
    };
    const first = window.setTimeout(go, 500);
    const timer = window.setInterval(go, 30_000);
    window.addEventListener("online", go);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      window.removeEventListener("online", go);
    };
  }, [waiting, deliver]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields: Fields = { signedAt: String(Date.now()) };
    for (const [k, v] of new FormData(e.currentTarget)) if (typeof v === "string") fields[k] = v;
    setBusy(true);
    setProblem("");
    const answer = await send(token, fields);
    setBusy(false);
    if (!answer) return store(token, fields);
    if (answer.ok || answer.closed) location.reload();
    else setProblem(answer.error ?? "This did not work. Try again.");
  }

  if (waiting) {
    const failed = waiting.includes('"what":"failed"');
    return (
      <div role="status" className="mt-6 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <CheckCircle2 className="h-6 w-6 shrink-0" />
        <div>
          <p className="text-base font-semibold">{failed ? "Kept on this phone" : "Signed, kept on this phone"}</p>
          <p className="mt-1">It goes to the office by itself when there is internet. Leave this page open, or open the link again later.</p>
          <button type="button" className={cn(publicGhostButton, "mt-3")} onClick={() => deliver(JSON.parse(waiting) as Fields)}>
            Try now
          </button>
        </div>
      </div>
    );
  }

  const alert = problem && (
    <p role="alert" className="text-sm text-red-600">
      {problem}
    </p>
  );

  if (!started) {
    return (
      <>
        <ul className="mt-6 divide-y divide-slate-100 rounded-lg border border-slate-200">
          {items.map((i) => (
            <li key={i.id} className="flex justify-between gap-3 px-3 py-3 text-sm">
              <span className="break-words text-slate-800">{i.name}</span>
              <span className="shrink-0 font-semibold tabular-nums text-slate-900">
                {i.quantity}
                {i.unit}
              </span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          disabled={busy}
          className={cn(publicButton, "mt-6 w-full py-3.5 text-base")}
          onClick={async () => {
            // Without internet the office just doesn't see "On the road" yet.
            if (navigator.onLine) {
              setBusy(true);
              await start!().catch(() => {});
              setBusy(false);
            }
            setStarted(true);
          }}
        >
          {busy ? "One moment..." : "Loaded, I am on my way"}
        </button>
      </>
    );
  }

  if (mode === "fail") {
    return (
      <form onSubmit={submit} className="mt-6 space-y-4">
        <input type="hidden" name="what" value="failed" />
        <div>
          <label htmlFor="reason" className={publicLabel}>
            Why could it not be delivered?
          </label>
          <textarea id="reason" name="reason" rows={3} required minLength={3} maxLength={500} className={cn(publicField, "text-base")} placeholder="For example, nobody was there" />
        </div>
        {alert}
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={busy} className={cn(publicButton, "bg-slate-800 text-white hover:bg-slate-900")}>
            {busy ? "Saving..." : "Close as not delivered"}
          </button>
          <button type="button" onClick={() => setMode("sign")} className={publicGhostButton}>
            Go back
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-6">
      {!online && (
        <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
          No internet right now. The customer can sign, it is sent later.
        </p>
      )}
      <fieldset>
        <legend className={publicLabel}>Check the goods together</legend>
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {items.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 px-3 py-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-slate-900">{i.name}</p>
                <p className="text-xs text-slate-500">
                  {i.sku}, sent {i.quantity}
                  {i.unit}
                </p>
              </div>
              <input
                name={`got_${i.id}`}
                type="number"
                inputMode="decimal"
                min="0"
                max={i.quantity}
                step={i.step}
                required
                value={got[i.id] ?? String(i.quantity)}
                onChange={(e) => setGot({ ...got, [i.id]: e.target.value })}
                aria-label={`Received of ${i.name}`}
                className={cn(publicField, "w-24 shrink-0 text-right text-base tabular-nums")}
              />
            </li>
          ))}
        </ul>
      </fieldset>
      <div>
        <label htmlFor="remark" className={publicLabel}>
          Remark {!less && <span className="font-normal text-slate-500">(optional)</span>}
        </label>
        <input id="remark" name="remark" required={less} maxLength={500} value={remark} onChange={(e) => setRemark(e.target.value)} className={cn(publicField, "text-base")} placeholder="For example, one box was damaged" />
      </div>
      <div>
        <label htmlFor="signedBy" className={publicLabel}>
          Name of the person who receives it
        </label>
        <input id="signedBy" name="signedBy" required minLength={2} maxLength={120} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} className={cn(publicField, "text-base")} />
      </div>
      <div>
        <p className={publicLabel}>Signature</p>
        <SignaturePad onChange={setSignature} />
        <input type="hidden" name="signature" value={signature} />
      </div>
      {alert}
      <button type="submit" disabled={busy || !signature} className={cn(publicButton, "w-full py-3.5 text-base")}>
        {busy ? "Saving..." : signature ? "Done, delivered" : "Sign in the box first"}
      </button>
      <button type="button" onClick={() => setMode("fail")} className="block w-full py-2 text-center text-sm font-medium text-slate-500 underline-offset-4 hover:text-slate-800 hover:underline">
        Could not deliver
      </button>
    </form>
  );
}
