import "server-only";
import { db } from "@/lib/db";
import { checkAuditSeals } from "@/lib/audit-seal";
import { formatDateTime } from "@/lib/utils";
import { findFraud, type Change, type FraudInput } from "@/lib/fraud-rules";

const DAY = 86_400_000;
/** How far back the checks look. Older findings stay in the list. */
const LOOK_BACK = 90 * DAY;
/** The parts of the audit log the rules read; deletes count everywhere. */
const READ = ["Product", "Invoice", "InvoicePayment", "Transaction", "Employee", "Supplier", "PayrollRun", "PayrollItem", "PurchaseOrder", "CreditNote", "SupplierBill", "BillPayment", "SarsPayment", "EmployeeTaxInfo", "User", "Export"];

export async function fraudInput(companyId: string, now = new Date()): Promise<FraudInput> {
  const since = new Date(now.getTime() - LOOK_BACK);
  const inOrder = { orderBy: { createdAt: "asc" as const } };
  const [changes, transactions, payments, purchaseOrders, orders, writeOffs, products, payItems, employees, creditNotes, users, settings, bills, bank] = await Promise.all([
    db.changeLog.findMany({ where: { companyId, at: { gte: since }, OR: [{ entity: { in: READ } }, { action: "DELETE" }] }, orderBy: { id: "desc" }, take: 30_000 }),
    db.transaction.findMany({ where: { companyId, type: "EXPENSE", date: { gte: new Date(now.getTime() - 365 * DAY) } }, select: { id: true, category: true, amount: true, description: true, date: true, purchaseOrderId: true, invoiceId: true } }),
    db.invoicePayment.findMany({ where: { companyId, createdAt: { gte: since } }, select: { invoiceId: true, userId: true } }),
    db.purchaseOrder.findMany({ where: { companyId, createdAt: { gte: since } }, ...inOrder, select: { id: true, poNumber: true, status: true, totalAmount: true, createdAt: true, receivedAt: true, supplier: { select: { id: true, name: true, createdAt: true } } } }),
    db.order.findMany({ where: { companyId, createdAt: { gte: since } }, ...inOrder, select: { id: true, orderNumber: true, createdAt: true, status: true, items: { select: { productId: true, quantity: true, unitPrice: true, product: { select: { name: true, cost: true } } } } } }),
    db.stockMovement.findMany({ where: { companyId, createdAt: { gte: since }, kind: "ADJUSTMENT", delta: { lt: 0 } }, ...inOrder, select: { id: true, createdAt: true, delta: true, reason: true, userId: true, user: { select: { name: true } }, product: { select: { name: true, cost: true } } } }),
    db.product.findMany({ where: { companyId }, select: { cost: true, stockQty: true } }),
    db.payrollItem.findMany({ where: { payrollRun: { companyId, periodEnd: { gte: since } } }, select: { id: true, grossPay: true, payrollRunId: true, payrollRun: { select: { status: true, periodStart: true, periodEnd: true, processedAt: true } }, employee: { select: { id: true, name: true, email: true, salary: true, status: true } } } }),
    db.employee.findMany({ where: { companyId }, select: { id: true, name: true, email: true, status: true } }),
    db.creditNote.findMany({ where: { companyId, createdAt: { gte: since } }, select: { id: true, creditNumber: true, amount: true, createdAt: true, userId: true, invoiceId: true } }),
    db.user.findMany({ where: { companyId }, select: { id: true, name: true } }),
    db.fraudSettings.findUnique({ where: { companyId }, select: { dayStart: true, dayEnd: true } }),
    db.supplierBill.findMany({ where: { companyId, createdAt: { gte: since } }, select: { id: true, billNumber: true, reference: true, totalAmount: true, issueDate: true, transactionId: true, supplier: { select: { id: true, name: true } }, purchaseOrder: { select: { poNumber: true, totalAmount: true } } } }),
    bankPicture(companyId, since),
  ]);
  const billed = new Set(bills.map((b) => b.transactionId));
  const names = new Map(users.map((u) => [u.id, u.name]));
  const credited = creditNotes.length ? await db.invoice.findMany({ where: { companyId, id: { in: creditNotes.map((n) => n.invoiceId) } }, select: { id: true, invoiceNumber: true } }) : [];
  const invoiceNumber = new Map(credited.map((i) => [i.id, i.invoiceNumber]));
  const short = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

  return {
    now,
    changes: changes.reverse() as unknown as Change[],
    expenses: transactions.map((t) => ({ ...t, createdBySystem: Boolean(t.purchaseOrderId || t.invoiceId || t.id.startsWith("payroll-") || t.id.startsWith("sars-") || billed.has(t.id)) })),
    bills: bills.map((b) => ({ id: b.id, billNumber: b.billNumber, reference: b.reference, total: b.totalAmount, issued: b.issueDate, supplier: b.supplier, order: b.purchaseOrder && { poNumber: b.purchaseOrder.poNumber, total: b.purchaseOrder.totalAmount } })),
    bank: { ...bank, missingIn: bank.missingIn.map((p) => ({ ...p, userName: (p.userId && names.get(p.userId)) || null })) },
    purchaseOrders: purchaseOrders.map((p) => ({ ...p, total: p.totalAmount })),
    sales: orders.map((o) => ({ orderId: o.id, orderNumber: o.orderNumber, at: o.createdAt, cancelled: o.status === "CANCELLED", lines: o.items.map((i) => ({ productId: i.productId, product: i.product.name, quantity: i.quantity, unitPrice: i.unitPrice, cost: i.product.cost })) })),
    writeOffs: writeOffs.map((w) => ({ id: w.id, at: w.createdAt, userId: w.userId, userName: w.user?.name ?? null, product: w.product.name, value: -w.delta * w.product.cost, reason: w.reason })),
    stockValue: products.reduce((s, p) => s + p.cost * p.stockQty, 0),
    payItems: payItems.map((p) => ({
      id: p.id,
      runId: p.payrollRunId,
      run: `${short(p.payrollRun.periodStart)} to ${short(p.payrollRun.periodEnd)}`,
      paid: p.payrollRun.status === "PAID",
      paidAt: p.payrollRun.processedAt,
      start: p.payrollRun.periodStart,
      end: p.payrollRun.periodEnd,
      gross: p.grossPay,
      employee: { id: p.employee.id, name: p.employee.name, email: p.employee.email, salary: p.employee.salary, active: p.employee.status === "ACTIVE" },
    })),
    employees: employees.map((e) => ({ id: e.id, name: e.name, email: e.email, active: e.status === "ACTIVE" })),
    creditNotes: creditNotes.map((n) => ({ id: n.id, creditNumber: n.creditNumber, amount: n.amount, at: n.createdAt, userId: n.userId, userName: (n.userId && names.get(n.userId)) || null, invoiceId: n.invoiceId, invoiceNumber: invoiceNumber.get(n.invoiceId) ?? "an invoice", paymentUserIds: payments.filter((p) => p.invoiceId === n.invoiceId && p.userId).map((p) => p.userId!) })),
    people: users.length,
    hours: { start: settings?.dayStart ?? 5, end: settings?.dayEnd ?? 22 },
  };
}

/** What the bank statements cover, and what is on one side only. */
async function bankPicture(companyId: string, since: Date) {
  const [range, matched] = await Promise.all([
    db.bankLine.aggregate({ where: { companyId }, _min: { date: true }, _max: { date: true } }),
    db.bankMatch.findMany({ where: { kind: "INVOICE_PAYMENT", line: { companyId } }, select: { recordId: true } }),
  ]);
  // Nothing matched yet means nobody did the matching, not that money is gone.
  if (!range._min.date || !range._max.date || matched.length === 0) return { covered: null, missingIn: [], open: [] };
  const seen = new Set(matched.map((m) => m.recordId));
  // Transfers only: card machines pay out a whole day at once, so one card
  // payment can't be found by its amount.
  const [payments, open] = await Promise.all([
    db.invoicePayment.findMany({ where: { companyId, paidAt: { gte: since }, method: "BANK_TRANSFER" }, select: { id: true, amount: true, paidAt: true, userId: true, invoice: { select: { id: true, invoiceNumber: true } } } }),
    db.bankLine.findMany({ where: { companyId, status: "NEW", date: { gte: since } }, select: { id: true, date: true, amount: true, description: true, import: { select: { createdAt: true } } } }),
  ]);
  return {
    covered: { from: range._min.date, to: range._max.date },
    missingIn: payments.filter((p) => !seen.has(p.id)).map((p) => ({ id: p.id, amount: p.amount, date: p.paidAt, invoiceId: p.invoice.id, invoiceNumber: p.invoice.invoiceNumber, userId: p.userId })),
    open: open.map((l) => ({ id: l.id, date: l.date, amount: l.amount, description: l.description, importedAt: l.import?.createdAt ?? l.date })),
  };
}

/** Runs every check and stores what is new. A finding someone already
 * decided on is never raised again. Returns how many are new. */
export async function scanCompany(companyId: string, now = new Date()): Promise<number> {
  const findings = findFraud(await fraudInput(companyId, now));
  if (findings.length === 0) return 0;
  const { count } = await db.fraudAlert.createMany({ data: findings.map((f) => ({ ...f, companyId })), skipDuplicates: true });
  return count;
}

/** Once a day per company: is the sealed part of the log still untouched?
 * Someone with the database password could switch its protection off. */
const lastSealCheck = new Map<string, number>();
async function watchSeal(companyId: string, now: Date) {
  if (now.getTime() - (lastSealCheck.get(companyId) ?? 0) < DAY) return;
  lastSealCheck.set(companyId, now.getTime());
  const seal = await checkAuditSeals(companyId);
  if (seal.ok) return;
  await db.fraudAlert.createMany({
    data: [{ companyId, rule: "log-touched", key: `log-touched:${seal.to.toISOString()}`, level: "HIGH", title: "The audit log was changed from outside AIBOS", detail: `Lines saved between ${formatDateTime(seal.from)} and ${formatDateTime(seal.to)} no longer match their seal. Only someone with access to the database itself can do this. Change the database password.`, href: "/dashboard/security/log" }],
    skipDuplicates: true,
  });
}

/** Every company where something happened lately (or that was never checked). */
export async function scanActiveCompanies(now = new Date()) {
  const active = await db.changeLog.findMany({ where: { companyId: { not: null }, at: { gte: new Date(now.getTime() - 60 * 60_000) } }, distinct: ["companyId"], select: { companyId: true } });
  for (const { companyId } of active) {
    try {
      if (companyId && (await db.company.count({ where: { id: companyId } }))) {
        await scanCompany(companyId, now);
        await watchSeal(companyId, now);
      }
    } catch (e) {
      console.error(`[fraud] check failed for company ${companyId}:`, e);
    }
  }
}
