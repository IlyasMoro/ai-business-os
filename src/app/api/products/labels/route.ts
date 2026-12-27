import { NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { requireModuleApi } from "@/lib/dal";
import { db } from "@/lib/db";
import { barsFor } from "@/lib/barcode";
import { drawable, wrapText } from "@/lib/pdf-text";
import { formatCurrencyPlain } from "@/lib/utils";

const MM = 72 / 25.4;
/** 3 by 8 labels of 70 by 37 mm on A4, the common label sheet. */
const [W, H, PER_ROW, ROWS] = [70 * MM, 37 * MM, 3, 8];
const MAX = 2400;

export async function POST(request: Request) {
  const session = await requireModuleApi("inventory");
  if (session instanceof Response) return session;
  const form = await request.formData();
  const wanted = new Map<string, number>();
  for (const [k, v] of form.entries()) {
    const n = Math.floor(Number(v));
    if (k !== "price" && n > 0) wanted.set(k, Math.min(480, n));
  }
  const products = await db.product.findMany({ where: { companyId: session.companyId, id: { in: [...wanted.keys()] } }, orderBy: { name: "asc" }, select: { id: true, name: true, sku: true, barcode: true, unitPrice: true, unit: true } });
  if (products.length === 0) return new NextResponse("Fill in how many labels you want of at least one product, then try again.", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const black = rgb(0, 0, 0);
  const all = products.flatMap((p) => Array.from({ length: wanted.get(p.id)! }, () => p)).slice(0, MAX);
  let page = doc.addPage([595.28, 841.89]);
  all.forEach((p, i) => {
    const at = i % (PER_ROW * ROWS);
    if (i > 0 && at === 0) page = doc.addPage([595.28, 841.89]);
    const x = (at % PER_ROW) * W;
    const y = 841.89 - (Math.floor(at / PER_ROW) + 1) * H;
    const center = (text: string, size: number, dy: number, f = font) => {
      const t = drawable(f, text);
      page.drawText(t, { x: x + (W - f.widthOfTextAtSize(t, size)) / 2, y: y + dy, size, font: f, color: black });
    };
    const name = wrapText(bold, p.name, 9, W - 20);
    center(name.length > 1 ? `${name[0].slice(0, 34)}...` : name[0], 9, H - 17, bold);
    const code = barsFor(p);
    if (code) {
      // At least 0.25 mm a bar, and quiet space on both sides.
      const unit = Math.min(1.05, (W - 28) / code.bars.length);
      const start = x + (W - unit * code.bars.length) / 2;
      let run = 0;
      [...code.bars, "0"].forEach((b, n) => {
        if (b === "1") run++;
        else if (run) {
          page.drawRectangle({ x: start + (n - run) * unit, y: y + 30, width: run * unit, height: H - 52, color: black });
          run = 0;
        }
      });
      center(code.text, 8, 20);
    } else center(p.sku, 8, 20);
    if (form.get("price")) center(`${formatCurrencyPlain(p.unitPrice)}${p.unit === "KG" ? " per kg" : p.unit === "L" ? " per litre" : ""}`, 10, 7, bold);
  });
  return new NextResponse(Buffer.from(await doc.save()), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="labels.pdf"', "Cache-Control": "private, no-store" } });
}
