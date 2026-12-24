import { NextResponse } from "next/server";
import { requireModuleApi } from "@/lib/dal";
import { db } from "@/lib/db";
import { lockedWhere } from "@/lib/branches";
import { generateInvoicePdf } from "@/lib/invoice-pdf";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const session = await requireModuleApi("invoicing");
  if (session instanceof Response) return session;

  const invoice = await db.invoice.findUnique({
    where: { id, companyId: session.companyId, ...(await lockedWhere()) },
    include: {
      customer: { select: { name: true, email: true } },
      branch: { select: { address: true } },
      companyRef: { select: { name: true, logoData: true, logoMimeType: true } },
      lineItems: { select: { description: true, quantity: true, unitPrice: true, product: { select: { unit: true } } } },
    },
  });

  if (!invoice) {
    return new NextResponse("Not found", { status: 404 });
  }

  const pdfBytes = await generateInvoicePdf({
    invoiceNumber: invoice.invoiceNumber,
    status: invoice.status,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    taxRate: invoice.taxRate,
    totalAmount: invoice.totalAmount,
    amountPaid: invoice.amountPaid,
    amountCredited: invoice.amountCredited,
    companyName: invoice.companyRef.name,
    companyAddress: invoice.branch?.address,
    customerName: invoice.customer.name,
    customerEmail: invoice.customer.email,
    lineItems: invoice.lineItems.map((l) => ({ ...l, unit: l.product?.unit })),
    logoData: invoice.companyRef.logoData ? new Uint8Array(invoice.companyRef.logoData) : undefined,
    logoMimeType: invoice.companyRef.logoMimeType,
  });

  return new NextResponse(new Uint8Array(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${invoice.invoiceNumber}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
