import { NextResponse } from "next/server";
import { requireModuleApi } from "@/lib/dal";
import { deliveryNotePdf } from "@/lib/delivery-pdf";
import { contentDisposition } from "@/lib/document-files";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireModuleApi("sales");
  if (session instanceof Response) return session;
  const pdf = await deliveryNotePdf(session.companyId, (await params).id);
  if (!pdf) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(Buffer.from(pdf.bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": contentDisposition("application/pdf", pdf.filename), "Cache-Control": "private, no-store" } });
}
