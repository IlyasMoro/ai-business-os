import "server-only";
import { db } from "@/lib/db";
import { booksLocked } from "@/lib/fraud-guard";
import { emailInvoice } from "@/lib/invoice-email";
import { takeInvoiceNumber } from "@/lib/invoice-number";
import { computeInvoiceTotal } from "@/lib/invoicing-math";
import { nextAfter } from "@/lib/repeat";

/** Makes the invoice for one due date and moves on to the next date in the
 * same step, so two runs at once can never make it twice. */
export async function runRepeatInvoice(id: string, companyId: string): Promise<{ invoiceId: string; sent: boolean } | null> {
  const r = await db.repeatInvoice.findFirst({ where: { id, companyId, active: true }, include: { lines: true } });
  if (!r || r.lines.length === 0) return null;
  const next = nextAfter(r.nextDate, r.every, r.anchorDay);
  const issueDate = (await booksLocked(companyId, r.nextDate)) ? new Date() : r.nextDate;
  const invoiceId = await db.$transaction(async (tx) => {
    const claimed = await tx.repeatInvoice.updateMany({ where: { id, active: true, nextDate: r.nextDate }, data: { nextDate: next, lastError: null, ...(r.endDate && next > r.endDate ? { active: false } : {}) } });
    if (claimed.count !== 1) return null;
    const invoice = await tx.invoice.create({
      data: {
        invoiceNumber: await takeInvoiceNumber(tx, companyId),
        companyId,
        customerId: r.customerId,
        branchId: r.branchId,
        repeatInvoiceId: r.id,
        issueDate,
        dueDate: new Date(issueDate.getTime() + r.dueDays * 86_400_000),
        taxRate: r.taxRate,
        totalAmount: computeInvoiceTotal(r.lines, r.taxRate),
        lineItems: { create: r.lines.map((l) => ({ description: l.description, quantity: l.quantity, unitPrice: l.unitPrice, productId: l.productId })) },
      },
      select: { id: true },
    });
    return invoice.id;
  });
  if (!invoiceId) return null;
  if (!r.autoSend) return { invoiceId, sent: false };
  const result = await emailInvoice(companyId, invoiceId);
  if (result !== "sent") {
    await db.repeatInvoice.update({ where: { id }, data: { lastError: result === "no-email" ? "The customer has no email address, so the last invoice is waiting as a draft." : "The last invoice could not be emailed and is waiting as a draft." } });
  }
  return { invoiceId, sent: result === "sent" };
}

/** Everything that is due, for every company. After a long pause each missed
 * date still gets its invoice, a few at a time. */
export async function runDueRepeatInvoices(now = new Date()): Promise<number> {
  const today = new Date(now.getTime() + 2 * 3_600_000);
  let made = 0;
  for (let round = 0; round < 6; round++) {
    const due = await db.repeatInvoice.findMany({ where: { active: true, nextDate: { lte: today } }, select: { id: true, companyId: true }, take: 200 });
    if (due.length === 0) break;
    let progress = 0;
    for (const r of due) {
      try {
        if (await runRepeatInvoice(r.id, r.companyId)) progress++;
      } catch (err) {
        console.error(`[repeat] invoice ${r.id} failed:`, err);
      }
    }
    made += progress;
    if (progress === 0) break;
  }
  return made;
}
