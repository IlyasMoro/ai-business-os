import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logEvent } from "@/lib/audit";
import { BILL_STATUS_LABEL, billBalance, billStatus } from "@/lib/bill-rules";
import { toCsv } from "@/lib/csv";
import { requireModuleApi } from "@/lib/dal";
import { toDateInputValue } from "@/lib/utils";

export async function GET() {
  const session = await requireModuleApi("accounting");
  if (session instanceof Response) return session;
  await logEvent("EXPORT", { id: session.userId, companyId: session.companyId, name: session.name }, "Supplier bills");
  const bills = await db.supplierBill.findMany({ where: { companyId: session.companyId }, include: { supplier: { select: { name: true } }, purchaseOrder: { select: { poNumber: true } } }, orderBy: { issueDate: "desc" } });
  const csv = toCsv(
    ["Bill", "Supplier", "Their invoice number", "Purchase order", "For", "Date", "Due", "Total", "VAT", "Paid", "Still to pay", "Status"],
    bills.map((b) => [b.billNumber, b.supplier.name, b.reference, b.purchaseOrder?.poNumber, b.category, toDateInputValue(b.issueDate), toDateInputValue(b.dueDate), b.totalAmount, b.taxAmount, b.amountPaid, billBalance(b), BILL_STATUS_LABEL[billStatus(b)]])
  );
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="supplier_bills.csv"', "Cache-Control": "private, no-store" } });
}
