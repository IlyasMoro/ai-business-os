import "server-only";
import { startOfDay } from "date-fns";
import { daysLate } from "@/lib/ageing";
import { branchWhere, lockedWhere } from "@/lib/branches";
import { CHASE_REST_DAYS, chaseMessage, chaseTone } from "@/lib/chase";
import { customerScope } from "@/lib/crm-access";
import { customerStatementPdf } from "@/lib/customer-statement";
import { db } from "@/lib/db";
import { sendEmailForCompany } from "@/lib/email-for-company";
import { balanceDue, escapeHtml } from "@/lib/invoice-rules";

/** Customers with money past its due date, the ones to ask first on top. */
export async function customersToChase(companyId: string, sender: { name: string; company: string }, only?: string, now = new Date()) {
  const invoices = await db.invoice.findMany({
    where: { companyId, ...(await (only ? lockedWhere() : branchWhere())), status: { in: ["SENT", "OVERDUE"] }, dueDate: { lt: startOfDay(now) }, customer: { ...(await customerScope()), ...(only ? { id: only } : {}) } },
    select: { invoiceNumber: true, dueDate: true, totalAmount: true, amountPaid: true, amountCredited: true, lastReminderSentAt: true, customer: { select: { id: true, name: true, email: true, phone: true } } },
  });
  const people = new Map<string, { customer: (typeof invoices)[number]["customer"]; invoices: { invoiceNumber: string; dueDate: Date; owed: number }[]; asked: Date | null }>();
  for (const i of invoices) {
    const owed = balanceDue(i);
    if (owed <= 0 || daysLate(i.dueDate, now) <= 0) continue;
    const p = people.get(i.customer.id) ?? { customer: i.customer, invoices: [], asked: null };
    p.invoices.push({ invoiceNumber: i.invoiceNumber, dueDate: i.dueDate, owed });
    if (i.lastReminderSentAt && (!p.asked || i.lastReminderSentAt > p.asked)) p.asked = i.lastReminderSentAt;
    people.set(i.customer.id, p);
  }
  return [...people.values()]
    .map((p) => {
      const days = Math.max(...p.invoices.map((i) => daysLate(i.dueDate, now)));
      return {
        ...p.customer,
        owed: Math.round(p.invoices.reduce((s, i) => s + i.owed, 0) * 100) / 100,
        count: p.invoices.length,
        days,
        tone: chaseTone(days),
        asked: p.asked,
        rested: !p.asked || now.getTime() - p.asked.getTime() >= CHASE_REST_DAYS * 86_400_000,
        message: chaseMessage({ customer: p.customer.name, sender: sender.name, company: sender.company, invoices: p.invoices, now }),
      };
    })
    .sort((a, b) => Number(b.rested) - Number(a.rested) || b.owed - a.owed);
}
export type ToChase = Awaited<ReturnType<typeof customersToChase>>[number];

/** Remembers that a customer was asked, so nobody asks again too soon. The
 * automatic reminders (lib/automations.ts) look at the same date. */
export async function markChased(companyId: string, customerId: string) {
  await db.invoice.updateMany({ where: { companyId, customerId, status: { in: ["SENT", "OVERDUE"] }, dueDate: { lt: startOfDay(new Date()) } }, data: { lastReminderSentAt: new Date() } });
}

/** Emails the reminder with the statement attached, and notes it on the customer. */
export async function emailChase(companyId: string, to: ToChase & { email: string }, sender: { id: string; company: string }) {
  const pdf = await customerStatementPdf(companyId, to.id);
  await sendEmailForCompany(companyId, {
    to: to.email,
    subject: `Payment reminder from ${sender.company}`,
    html: `<p>${escapeHtml(to.message)}</p>${pdf ? "<p>Your statement is attached.</p>" : ""}<p>Kind regards,<br>${escapeHtml(sender.company)}</p>`,
    attachments: pdf ? [{ filename: pdf.filename, content: Buffer.from(pdf.bytes) }] : undefined,
  });
  await markChased(companyId, to.id);
  await db.crmActivity.create({ data: { type: "EMAIL", body: `Payment reminder emailed to ${to.email}:\n${to.message}`, companyId, customerId: to.id, authorId: sender.id } });
}
