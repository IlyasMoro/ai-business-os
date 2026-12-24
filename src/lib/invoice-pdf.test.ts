import { describe, expect, it, vi } from "vitest";
import { writeFileSync } from "node:fs";
import { PDFDocument, StandardFonts } from "pdf-lib";

vi.mock("server-only", () => ({}));
import { generateInvoicePdf } from "./invoice-pdf";
import { drawable, wrapText } from "./pdf-text";

const base = {
  invoiceNumber: "INV0042",
  status: "SENT",
  issueDate: new Date("2026-12-24"),
  dueDate: new Date("2027-01-23"),
  taxRate: 15,
  totalAmount: 1150,
  companyName: "Synmart",
  customerName: "Salt River Catering",
  customerEmail: "accounts@example.com",
  lineItems: [{ description: "Maize meal 10 kg", quantity: 10, unitPrice: 100 }],
};
const long = Array.from({ length: 60 }, (_, i) => ({
  description: i % 7 === 3 ? `Item ${i + 1}: stainless steel shelving unit, five shelves, 1800 x 900 x 450 mm, delivered and put together on site` : `Item ${i + 1}`,
  quantity: i + 1,
  unitPrice: 1234.5,
}));
const pagesOf = async (bytes: Uint8Array, name: string) => {
  if (process.env.PDF_OUT) writeFileSync(`${process.env.PDF_OUT}/${name}.pdf`, bytes);
  return (await PDFDocument.load(bytes)).getPageCount();
};

describe("document PDFs", () => {
  it("keeps a short invoice on one page", async () => {
    expect(await pagesOf(await generateInvoicePdf(base), "short")).toBe(1);
  });
  it("continues on more pages when there are many lines", async () => {
    const total = long.reduce((s, l) => s + l.quantity * l.unitPrice, 0) * 1.15;
    const bytes = await generateInvoicePdf({ ...base, companyName: "Mokoena and Daughters Catering Supplies and Equipment (Pty) Ltd", lineItems: long, totalAmount: total, amountPaid: 5000, notes: "Please pay by EFT and use the invoice number as reference. ".repeat(30) });
    expect(await pagesOf(bytes, "long")).toBeGreaterThan(2);
  });
  it("draws every kind, with characters the font doesn't know", async () => {
    for (const kind of ["Quote", "Purchase order", "Order"] as const) {
      const bytes = await generateInvoicePdf({ ...base, kind, customerName: "Café Ștefan 🎉 東京", lineItems: [{ description: "Gift box 🎁 → large", quantity: 1, unitPrice: 5 }], notes: "Line one\nLine two\tend" });
      expect(await pagesOf(bytes, kind)).toBe(1);
    }
  });
});

describe("pdf text", () => {
  it("replaces what the font can't draw and wraps whole words", async () => {
    const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    expect(drawable(font, "Café Ștefan 🎉")).toBe("Café Stefan ?");
    const lines = wrapText(font, "one two three " + "x".repeat(80), 10, 100);
    expect(lines.every((l) => font.widthOfTextAtSize(l, 10) <= 100)).toBe(true);
    expect(lines.join("").replace(/ /g, "")).toBe("onetwothree" + "x".repeat(80));
  });
});
