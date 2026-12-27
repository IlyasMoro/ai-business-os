import "server-only";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { deviceName, readSignature } from "@/lib/delivery-rules";
import { quantityError, roundQty } from "@/lib/quantity";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

/* Closing a delivery from the driver's phone: right away, or later when the
   signature was drawn without internet. */

/** `closed` means there is nothing left to send for this delivery. */
export type Closing = { error: string; closed?: boolean } | { ok: true };

const HOUR = 3_600_000;

export async function openNote(token: string) {
  if (!(await checkRateLimit(`delivery:${await getClientIp()}`, { max: 200, windowMs: HOUR }))) return { error: "Too many tries. Wait a while and try again." };
  const note = await db.deliveryNote.findUnique({ where: { publicToken: token }, select: { id: true, status: true, orderId: true, createdAt: true, items: { select: { id: true, quantity: true, product: { select: { name: true, unit: true } } } } } });
  if (!note) return { error: "This link is no longer valid. Ask the office for a new one.", closed: true };
  if (note.status === "DELIVERED" || note.status === "FAILED") return { error: "This delivery is already closed.", closed: true };
  return note;
}

export function refreshNote(note: { id: string; orderId: string }) {
  revalidatePath("/dashboard/sales/deliveries");
  revalidatePath(`/dashboard/sales/deliveries/${note.id}`);
  revalidatePath(`/dashboard/sales/${note.orderId}`);
}

/** The moment on the driver's phone, when it was sent later. A clock that is
 * clearly wrong is not believed. */
function momentOf(formData: FormData, since: Date): Date {
  const now = Date.now();
  const t = Number(formData.get("signedAt"));
  return Number.isFinite(t) && t > since.getTime() && t <= now && now - t < 7 * 24 * HOUR ? new Date(t) : new Date(now);
}

export async function closeAsSigned(token: string, formData: FormData): Promise<Closing> {
  const name = String(formData.get("signedBy") ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 120) return { error: "Fill in the name of the person who receives the goods." };
  const signature = readSignature(String(formData.get("signature") ?? ""));
  if (!signature) return { error: "The customer still has to sign in the box." };
  const note = await openNote(token);
  if ("error" in note) return note;

  const got: { id: string; delivered: number }[] = [];
  for (const i of note.items) {
    const raw = String(formData.get(`got_${i.id}`) ?? i.quantity).replace(",", ".");
    const n = raw.trim() === "" ? NaN : Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > i.quantity) return { error: `${i.product.name}: fill in a number from 0 to ${i.quantity}.` };
    const problem = n > 0 ? quantityError(n, i.product.unit) : null;
    if (problem) return { error: `${i.product.name}: ${problem}` };
    got.push({ id: i.id, delivered: roundQty(n) });
  }
  if (got.every((g) => g.delivered === 0)) return { error: "Nothing was taken. Use Could not deliver instead." };
  const remark = String(formData.get("remark") ?? "").trim().slice(0, 500) || null;
  if (!remark && note.items.some((i, n) => got[n].delivered < i.quantity)) return { error: "The customer took less than was sent. Write down why." };

  const by = { signedIp: await getClientIp(), signedDevice: deviceName((await headers()).get("user-agent")), signedAt: momentOf(formData, note.createdAt) };
  const done = await db.$transaction(async (tx) => {
    // Two taps on Done, or two phones: only the first one counts.
    const { count } = await tx.deliveryNote.updateMany({ where: { id: note.id, status: { in: ["READY", "ON_ROAD"] } }, data: { ...by, status: "DELIVERED", signedBy: name, signature, remark } });
    if (count === 0) return false;
    for (const g of got) await tx.deliveryNoteItem.update({ where: { id: g.id }, data: { delivered: g.delivered } });
    return true;
  });
  if (!done) return { error: "This delivery is already closed.", closed: true };
  refreshNote(note);
  return { ok: true };
}

export async function closeAsFailed(token: string, formData: FormData): Promise<Closing> {
  const remark = String(formData.get("reason") ?? "").trim().slice(0, 500);
  if (remark.length < 3) return { error: "Write down why it could not be delivered." };
  const note = await openNote(token);
  if ("error" in note) return note;
  const { count } = await db.deliveryNote.updateMany({ where: { id: note.id, status: { in: ["READY", "ON_ROAD"] } }, data: { status: "FAILED", remark, signedAt: momentOf(formData, note.createdAt), signedIp: await getClientIp(), signedDevice: deviceName((await headers()).get("user-agent")) } });
  if (count === 0) return { error: "This delivery is already closed.", closed: true };
  refreshNote(note);
  return { ok: true };
}
