/* Delivery notes: what is left to deliver, and reading the signature the
   customer drew on the driver's phone. Pure. */

import { roundQty } from "@/lib/quantity";

export type DeliveryState = "READY" | "ON_ROAD" | "DELIVERED" | "FAILED";
export const DELIVERY_LABEL: Record<DeliveryState, string> = { READY: "Ready", ON_ROAD: "On the road", DELIVERED: "Delivered", FAILED: "Not delivered" };
export const DELIVERY_TONE = { READY: "yellow", ON_ROAD: "blue", DELIVERED: "green", FAILED: "red" } as const;

export const deliveryNumber = (seq: number) => `DN${String(seq).padStart(4, "0")}`;

/** Per product: ordered, minus what is on notes that did not fail. A signed
 * note counts what the customer really took. */
export function leftToDeliver(items: { productId: string; quantity: number }[], notes: { status: DeliveryState; items: { productId: string; quantity: number; delivered: number | null }[] }[]): Map<string, number> {
  const left = new Map<string, number>();
  for (const i of items) left.set(i.productId, roundQty((left.get(i.productId) ?? 0) + i.quantity));
  for (const n of notes) {
    if (n.status === "FAILED") continue;
    for (const i of n.items) left.set(i.productId, roundQty(Math.max(0, (left.get(i.productId) ?? 0) - (i.delivered ?? i.quantity))));
  }
  return left;
}

const MAX_SIGNATURE = 200_000;

/** The PNG inside a data URL from the signature pad, or null when it isn't one. */
export function readSignature(dataUrl: string): Uint8Array<ArrayBuffer> | null {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl.length > MAX_SIGNATURE * 1.4 ? "" : dataUrl);
  if (!m) return null;
  const bytes = new Uint8Array(Buffer.from(m[1], "base64"));
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b);
  return png && bytes.length > 100 && bytes.length <= MAX_SIGNATURE ? bytes : null;
}

/** "Android phone" out of the browser's long name for itself. */
export function deviceName(agent: string | null): string {
  if (!agent) return "Unknown device";
  if (/iPhone/.test(agent)) return "iPhone";
  if (/iPad/.test(agent)) return "iPad";
  if (/Android/.test(agent)) return /Android [\d.]+; ([^;)]+?)(?: Build|\))/.exec(agent)?.[1]?.replace(/^K$/, "Android phone").slice(0, 60) ?? "Android phone";
  if (/Windows/.test(agent)) return "Windows computer";
  if (/Mac OS/.test(agent)) return "Mac";
  return "Other device";
}
