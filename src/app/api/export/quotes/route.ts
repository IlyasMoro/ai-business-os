import { NextResponse } from "next/server";
import { requireModuleApi } from "@/lib/dal";
import { db } from "@/lib/db";
import { logEvent } from "@/lib/audit";
import { branchWhere } from "@/lib/branches";
import { quoteScope } from "@/lib/crm-access";
import { QUOTE_STATUS_LABELS, displayStatus } from "@/lib/quotes";
import { toCsv } from "@/lib/csv";

export async function GET() {
  const session = await requireModuleApi("quotes");
  if (session instanceof Response) return session;
  await logEvent("EXPORT", { id: session.userId, companyId: session.companyId, name: session.name }, "Quotes");

  // The same quotes as the Quotes page: this branch, and one's own when limited to those.
  const quotes = await db.quote.findMany({
    where: { companyId: session.companyId, ...(await branchWhere()), ...(await quoteScope()) },
    orderBy: { createdAt: "desc" },
    select: {
      quoteNumber: true,
      status: true,
      totalAmount: true,
      validUntil: true,
      createdAt: true,
      customer: { select: { name: true, email: true } },
      owner: { select: { name: true } },
    },
  });

  const now = new Date();
  const csv = toCsv(
    ["Quote Number", "Customer", "Customer Email", "Status", "Total Amount", "Valid Until", "Owner", "Created At"],
    quotes.map((q) => [q.quoteNumber, q.customer.name, q.customer.email, QUOTE_STATUS_LABELS[displayStatus(q, now)], q.totalAmount, q.validUntil, q.owner?.name, q.createdAt])
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="quotes.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
