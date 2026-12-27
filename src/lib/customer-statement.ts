import "server-only";
import { db } from "@/lib/db";
import { lockedWhere } from "@/lib/branches";
import { ageByPerson, BUCKETS, daysLate } from "@/lib/ageing";
import { balanceDue } from "@/lib/invoice-rules";
import { pdfSheet } from "@/lib/pdf-sheet";
import { statementLines } from "@/lib/statement-lines";
import { formatCurrencyPlain, formatDate } from "@/lib/utils";

/** Everything between the company and one customer over the last months: what
 * was billed, paid and credited, and what is still open by how late it is. */
export async function customerStatement(companyId: string, customerId: string, now = new Date()) {
  const customer = await db.customer.findFirst({
    where: { id: customerId, companyId },
    select: {
      name: true,
      company: true,
      email: true,
      address: true,
      companyRef: { select: { name: true, logoData: true, logoMimeType: true, branches: { where: { isMain: true }, select: { address: true }, take: 1 } } },
      invoices: {
        // Someone who works at one branch sees that branch's invoices only.
        where: { status: { not: "DRAFT" }, ...(await lockedWhere()) },
        orderBy: { issueDate: "asc" },
        select: { id: true, invoiceNumber: true, issueDate: true, dueDate: true, totalAmount: true, amountPaid: true, amountCredited: true, payments: { select: { amount: true, paidAt: true } }, creditNotes: { select: { creditNumber: true, amount: true, createdAt: true } } },
      },
    },
  });
  if (!customer) return null;
  const { rows } = ageByPerson(customer.invoices.map((i) => ({ personId: customerId, name: customer.name, dueDate: i.dueDate, owed: balanceDue(i) })), now);
  const aged = rows[0] ?? null;
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3, 1));
  const { before, lines, balance } = statementLines(customer.invoices, from);
  return { customer, aged, open: customer.invoices.filter((i) => balanceDue(i) > 0), from, before, lines, balance };
}

export async function customerStatementPdf(companyId: string, customerId: string, now = new Date()) {
  const s = await customerStatement(companyId, customerId, now);
  if (!s) return null;
  const c = s.customer.companyRef;
  const money = formatCurrencyPlain;
  const pdf = await pdfSheet({ name: c.name, address: c.branches[0]?.address, logoData: c.logoData ? new Uint8Array(c.logoData) : null, logoMimeType: c.logoMimeType }, "Statement", formatDate(now));
  pdf.text("For", { bold: true });
  pdf.text(s.customer.name);
  if (s.customer.company && s.customer.company !== s.customer.name) pdf.text(s.customer.company);
  if (s.customer.address) pdf.text(s.customer.address, { gray: true, width: 260 });
  pdf.gap(12);
  pdf.table([
    { title: "Date", width: 75 },
    { title: "What", width: 180 },
    { title: "Billed", width: 80, right: true },
    { title: "Paid or credited", width: 80, right: true },
    { title: "Balance", width: 80, right: true },
  ]);
  pdf.row([formatDate(s.from), "Balance before", "", "", money(s.before)], { gray: true });
  for (const l of s.lines) pdf.row([formatDate(l.date), l.text, l.amount > 0 ? money(l.amount) : "", l.amount < 0 ? money(-l.amount) : "", money(l.balance)]);
  pdf.row(["", "To pay", "", "", money(s.aged?.total ?? 0)], { bold: true, line: true });
  pdf.endTable();
  if (s.open.length > 0) {
    pdf.gap(16);
    pdf.text("Still open", { bold: true });
    pdf.gap(4);
    pdf.table([
      { title: "Invoice", width: 115 },
      { title: "Due date", width: 120 },
      { title: "Late", width: 120 },
      { title: "To pay", width: 140, right: true },
    ]);
    for (const i of s.open) {
      const days = daysLate(i.dueDate, now);
      pdf.row([i.invoiceNumber, formatDate(i.dueDate), days > 0 ? `${days} ${days === 1 ? "day" : "days"}` : "Not due yet", money(balanceDue(i))]);
    }
    pdf.endTable();
    pdf.gap(10);
    pdf.facts(BUCKETS.map((b) => [b.label, money(s.aged![b.key])] as [string, string]), 5);
  }
  const bytes = await pdf.save();
  return { bytes, filename: `Statement ${s.customer.name.replace(/[^\w .-]/g, "")}.pdf`, statement: s };
}
