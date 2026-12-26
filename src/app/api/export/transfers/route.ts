import { NextResponse } from "next/server";
import { requireModuleApi } from "@/lib/dal";
import { db } from "@/lib/db";
import { logEvent } from "@/lib/audit";
import { getBranchContext } from "@/lib/branches";
import { toCsv } from "@/lib/csv";

/** One row per product moved. */
export async function GET() {
  const session = await requireModuleApi("transfers");
  if (session instanceof Response) return session;
  await logEvent("EXPORT", { id: session.userId, companyId: session.companyId, name: session.name }, "Transfers");
  const { viewBranchId } = await getBranchContext();

  const transfers = await db.stockTransfer.findMany({
    where: {
      companyId: session.companyId,
      ...(viewBranchId ? { OR: [{ fromBranchId: viewBranchId }, { toBranchId: viewBranchId }] } : {}),
    },
    orderBy: { createdAt: "desc" },
    select: {
      transferNumber: true,
      status: true,
      createdAt: true,
      fromBranch: { select: { name: true } },
      toBranch: { select: { name: true } },
      items: { select: { quantity: true, product: { select: { name: true, sku: true } } } },
    },
  });

  const csv = toCsv(
    ["Transfer Number", "From", "To", "Status", "Product", "SKU", "Quantity", "Created At"],
    transfers.flatMap((t) => t.items.map((i) => [t.transferNumber, t.fromBranch.name, t.toBranch.name, t.status, i.product.name, i.product.sku, i.quantity, t.createdAt]))
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="transfers.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
