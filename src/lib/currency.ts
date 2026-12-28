/* The two currencies AIBOS is sold in. Rand comes first: it is made for
   South African companies. Dollars are for companies elsewhere. The amounts
   are set by hand in lib/plans.ts and lib/enterprise.ts, not converted, and
   each Stripe price carries both (scripts/stripe-plans.ts). */

export type Currency = "zar" | "usd";

export const CURRENCIES: { id: Currency; label: string; short: string }[] = [
  { id: "zar", label: "Rand", short: "R" },
  { id: "usd", label: "US dollar", short: "$" },
];

export const DEFAULT_CURRENCY: Currency = "zar";

export function asCurrency(value: unknown): Currency {
  return value === "usd" ? "usd" : DEFAULT_CURRENCY;
}

/** A subscription price: "R1,990" or "$229". */
export function priceText(amount: number, currency: Currency): string {
  return `${currency === "zar" ? "R" : "$"}${amount.toLocaleString("en-US")}`;
}
