/* The lines of a customer statement with a running balance. Pure. */

type InvoiceIn = { invoiceNumber: string; issueDate: Date; dueDate: Date; totalAmount: number; amountPaid: number; payments: { amount: number; paidAt: Date }[]; creditNotes: { creditNumber: string; amount: number; createdAt: Date }[] };
export type StatementLine = { date: Date; text: string; amount: number; balance: number };

const cents = (n: number) => Math.round(n * 100) / 100;

/** Everything from `from` on; what came earlier is one balance on top. */
export function statementLines(invoices: InvoiceIn[], from: Date, now = new Date()): { before: number; lines: StatementLine[]; balance: number } {
  // Invoices paid before AIBOS kept each payment: the day is not known, so
  // they count as paid on their due date.
  const unlisted = (i: InvoiceIn) => cents(i.amountPaid - i.payments.reduce((s, p) => s + p.amount, 0));
  const all = invoices
    .flatMap((i) => [
      { date: i.issueDate, order: 0, text: `Invoice ${i.invoiceNumber}`, amount: i.totalAmount },
      ...i.payments.map((p) => ({ date: p.paidAt, order: 1, text: `Payment for ${i.invoiceNumber}`, amount: -p.amount })),
      ...(unlisted(i) > 0 ? [{ date: i.dueDate < now ? i.dueDate : now, order: 1, text: `Payment for ${i.invoiceNumber}`, amount: -unlisted(i) }] : []),
      ...i.creditNotes.map((c) => ({ date: c.createdAt, order: 1, text: `Credit note ${c.creditNumber} on ${i.invoiceNumber}`, amount: -c.amount })),
    ])
    .sort((a, b) => a.date.getTime() - b.date.getTime() || a.order - b.order);
  let balance = 0;
  let before = 0;
  const lines: StatementLine[] = [];
  for (const l of all) {
    balance = cents(balance + l.amount);
    if (l.date < from) before = balance;
    else lines.push({ date: l.date, text: l.text, amount: l.amount, balance });
  }
  return { before, lines, balance };
}
