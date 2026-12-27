"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { lockedWhere, resolveNewRecordBranch } from "@/lib/branches";
import { runRepeatInvoice } from "@/lib/repeat-runner";
import { quantityError } from "@/lib/quantity";
import { EVERY_LABEL, type Every } from "@/lib/repeat";

const PAGE = "/dashboard/invoicing/repeat";
export type RepeatState = { message: string } | undefined;
type LineIn = { description: string; quantity: number; unitPrice: number; productId: string | null };

async function read(companyId: string, f: FormData) {
  const customer = await db.customer.findFirst({ where: { id: String(f.get("customerId") ?? ""), companyId }, select: { id: true } });
  if (!customer) return { problem: "Choose the customer." } as const;
  const every = String(f.get("every")) as Every;
  if (!(every in EVERY_LABEL)) return { problem: "Choose how often it repeats." } as const;
  const day = (k: string) => {
    const v = String(f.get(k) ?? "");
    const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
  };
  const nextDate = day("nextDate");
  const endDate = day("endDate");
  if (!nextDate) return { problem: "Enter the date of the next invoice." } as const;
  if (nextDate.getTime() < Date.now() - 45 * 86_400_000) return { problem: "The next invoice can't be more than 45 days ago." } as const;
  if (endDate && endDate < nextDate) return { problem: "The last date can't be before the next invoice." } as const;
  const [dueDays, taxRate] = [Number(f.get("dueDays")), Number(f.get("taxRate") || 0)];
  if (!Number.isInteger(dueDays) || dueDays < 0 || dueDays > 365) return { problem: "Enter how many days the customer has to pay." } as const;
  if (!(taxRate >= 0 && taxRate <= 100)) return { problem: "Enter a VAT rate between 0 and 100." } as const;

  let raw: unknown;
  try {
    raw = JSON.parse(String(f.get("lines") ?? "[]"));
  } catch {
    raw = [];
  }
  const lines: LineIn[] = (Array.isArray(raw) ? raw.slice(0, 100) : [])
    .map((l) => ({ description: String(l?.description ?? "").trim().slice(0, 500), quantity: Number(l?.quantity), unitPrice: Number(l?.unitPrice), productId: typeof l?.productId === "string" && l.productId ? l.productId : null }))
    .filter((l) => l.description || l.productId);
  if (lines.length === 0) return { problem: "Add at least one line." } as const;
  const products = new Map((await db.product.findMany({ where: { companyId, id: { in: lines.flatMap((l) => l.productId ?? []) } }, select: { id: true, unit: true, name: true } })).map((p) => [p.id, p]));
  for (const l of lines) {
    if (!(l.quantity > 0) || !(l.unitPrice >= 0)) return { problem: `Enter a quantity and a price for ${l.description || "each line"}.` } as const;
    if (!l.productId) continue;
    const p = products.get(l.productId);
    if (!p) return { problem: "One of the products is gone." } as const;
    const wrong = quantityError(l.quantity, p.unit);
    if (wrong) return { problem: `${p.name}: ${wrong}` } as const;
    l.description ||= p.name;
  }
  return { data: { customerId: customer.id, every, nextDate, anchorDay: nextDate.getUTCDate(), endDate, dueDays, taxRate, autoSend: f.get("autoSend") === "on", note: String(f.get("note") ?? "").trim().slice(0, 300) || null }, lines } as const;
}

export async function saveRepeat(id: string | null, _state: RepeatState, formData: FormData): Promise<RepeatState> {
  const { companyId } = await verifySession();
  const r = await read(companyId, formData);
  if ("problem" in r) return { message: r.problem! };
  if (id) {
    const found = await db.repeatInvoice.findFirst({ where: { id, companyId, ...(await lockedWhere()) }, select: { id: true, nextDate: true, anchorDay: true } });
    if (!found) return { message: "This repeat invoice is gone." };
    // Same date as before: keep the day it was meant for (the 31st, shown as the 28th).
    const anchorDay = found.nextDate.getTime() === r.data.nextDate.getTime() ? found.anchorDay : r.data.anchorDay;
    await db.$transaction([
      db.repeatInvoiceLine.deleteMany({ where: { repeatInvoiceId: id } }),
      db.repeatInvoice.update({ where: { id }, data: { ...r.data, anchorDay, lastError: null, lines: { create: r.lines } } }),
    ]);
  } else {
    await db.repeatInvoice.create({ data: { ...r.data, companyId, branchId: await resolveNewRecordBranch(formData), lines: { create: r.lines } } });
  }
  revalidatePath(PAGE);
  redirect(`${PAGE}?saved=1`);
}

export async function pauseRepeat(id: string, active: boolean) {
  const { companyId } = await verifySession();
  await db.repeatInvoice.updateMany({ where: { id, companyId, ...(await lockedWhere()) }, data: { active } });
  revalidatePath(PAGE);
}

export async function deleteRepeat(id: string) {
  const { companyId } = await verifySession();
  await db.repeatInvoice.deleteMany({ where: { id, companyId, ...(await lockedWhere()) } });
  revalidatePath(PAGE);
  redirect(PAGE);
}

/** The next one now, instead of waiting for its date. */
export async function runRepeatNow(id: string) {
  const { companyId } = await verifySession();
  const mine = await db.repeatInvoice.findFirst({ where: { id, companyId, ...(await lockedWhere()) }, select: { id: true } });
  const made = mine && (await runRepeatInvoice(id, companyId));
  revalidatePath("/dashboard/invoicing", "layout");
  redirect(made ? `/dashboard/invoicing/${made.invoiceId}` : PAGE);
}
