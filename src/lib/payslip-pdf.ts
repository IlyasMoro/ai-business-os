import { formatCurrencyPlain, formatDate } from "@/lib/utils";
import "server-only";
import { drawable, wrapText } from "@/lib/pdf-text";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

type PayslipData = {
  companyName: string;
  employeeName: string;
  position: string | null;
  periodStart: Date;
  periodEnd: Date;
  grossPay: number;
  deductions: number;
  /** Each deduction by name; one line "Deductions" when they are not known apart. */
  parts?: [string, number][];
  netPay: number;
  logoData?: Uint8Array;
  logoMimeType?: string | null;
};

export async function generatePayslipPdf(data: PayslipData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 420]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const margin = 50;
  let y = 370;
  const black = rgb(0.1, 0.1, 0.1);
  const gray = rgb(0.45, 0.45, 0.45);

  function text(content: string, x: number, size: number, useFont = font, color = black) {
    page.drawText(drawable(useFont, content), { x, y, size, font: useFont, color });
  }
  /** Ends at the right margin, however long the amount is. */
  function textRight(content: string, size: number, useFont = font) {
    text(content, 545 - useFont.widthOfTextAtSize(drawable(useFont, content), size), size, useFont);
  }

  if (data.logoData && data.logoMimeType) {
    const image =
      data.logoMimeType === "image/png" ? await doc.embedPng(data.logoData) : await doc.embedJpg(data.logoData);
    const height = 30;
    const width = Math.min((image.width / image.height) * height, 120);
    page.drawImage(image, { x: margin, y: y - height + 6, width, height });
    y -= height + 12;
  }

  textRight("Payslip", 18, bold);
  const nameSize = bold.widthOfTextAtSize(drawable(bold, data.companyName), 18) > 400 ? 13 : 18;
  wrapText(bold, data.companyName, nameSize, 400).slice(0, 2).forEach((line, i) => {
    if (i > 0) y -= nameSize + 3;
    text(line, margin, nameSize, bold);
  });
  y -= 26;
  text(
    `Pay period: ${formatDate(data.periodStart)} to ${formatDate(data.periodEnd)}`,
    margin,
    10,
    font,
    gray
  );
  y -= 40;

  text("Employee", margin, 10, bold);
  y -= 15;
  text(data.employeeName, margin, 12);
  if (data.position) {
    y -= 14;
    text(data.position, margin, 10, font, gray);
  }
  y -= 30;

  text("Gross pay", margin, 10, font, gray);
  textRight(`${formatCurrencyPlain(data.grossPay)}`, 10);
  for (const [label, amount] of data.parts?.length ? data.parts : [["Deductions", data.deductions] as const]) {
    y -= 18;
    text(label, margin, 10, font, gray);
    textRight(`-${formatCurrencyPlain(amount)}`, 10);
  }
  y -= 10;
  page.drawLine({ start: { x: margin, y }, end: { x: 545, y }, thickness: 0.5, color: gray });
  y -= 20;
  text("Net pay", margin, 12, bold);
  textRight(`${formatCurrencyPlain(data.netPay)}`, 12, bold);

  return doc.save();
}
