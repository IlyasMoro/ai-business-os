"use client";

import { useSyncExternalStore } from "react";
import { asCurrency, CURRENCIES, DEFAULT_CURRENCY, type Currency } from "@/lib/currency";
import { cn } from "@/lib/utils";

/* Rand or dollars, one choice for the whole site: the plan cards, the
   comparison table, the contact form and Billing change together, and the
   browser remembers it. */

const KEY = "aibos-currency";
const listeners = new Set<() => void>();
let chosen: Currency | null = null;

function read(): Currency {
  if (chosen === null) {
    try {
      chosen = asCurrency(window.localStorage.getItem(KEY));
    } catch {
      chosen = DEFAULT_CURRENCY;
    }
  }
  return chosen;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function setCurrency(currency: Currency) {
  chosen = currency;
  try {
    window.localStorage.setItem(KEY, currency);
  } catch {
    // Private windows can refuse storage: the choice still holds on this page.
  }
  listeners.forEach((l) => l());
}

export function useCurrency(): Currency {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_CURRENCY);
}

/** The Rand / US dollar switch, styled by the page it sits on. */
export function CurrencySwitch({ className, button, on }: { className?: string; button: string; on: string }) {
  const currency = useCurrency();
  return (
    <div role="group" aria-label="Currency" className={className}>
      {CURRENCIES.map((c) => (
        <button key={c.id} type="button" aria-pressed={currency === c.id} onClick={() => setCurrency(c.id)} className={cn(button, currency === c.id && on)}>
          {c.label}
        </button>
      ))}
    </div>
  );
}
