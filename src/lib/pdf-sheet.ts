import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage } from "pdf-lib";
import { drawable, wrapText } from "@/lib/pdf-text";

/* An A4 page to print figures or a form on, with the company's logo and
   name on top. It starts a new page by itself, repeats the column titles
   there and numbers the pages. */

export type PdfCompany = { name: string; address?: string | null; logoData?: Uint8Array | null; logoMimeType?: string | null };
export type Column = { title: string; width: number; right?: boolean };

const LEFT = 50;
const RIGHT = 545;
const BOTTOM = 64;
const BLACK = rgb(0.1, 0.1, 0.1);
const GRAY = rgb(0.45, 0.45, 0.45);

export async function pdfSheet(company: PdfCompany, heading: string, sub: string) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([595, 842]);
  let y = 792;
  let columns: Column[] = [];

  const draw = (text: string, x: number, size: number, f: PDFFont, color = BLACK) => page.drawText(drawable(f, text), { x, y, size, font: f, color });
  const drawRight = (text: string, right: number, size: number, f: PDFFont, color = BLACK) => {
    const t = drawable(f, text);
    page.drawText(t, { x: right - f.widthOfTextAtSize(t, size), y, size, font: f, color });
  };
  const rule = (from = LEFT, weight = 0.5) => page.drawLine({ start: { x: from, y }, end: { x: RIGHT, y }, thickness: weight, color: GRAY });
  function titles() {
    let x = LEFT;
    for (const c of columns) {
      if (c.right) drawRight(c.title, x + c.width, 9, bold);
      else draw(c.title, x, 9, bold);
      x += c.width;
    }
    y -= 7;
    rule();
    y -= 15;
  }
  function room(height: number) {
    if (y - height >= BOTTOM) return;
    page = doc.addPage([595, 842]);
    y = 792;
    draw(`${heading}, continued`, LEFT, 10, font, GRAY);
    y -= 26;
    if (columns.length) titles();
  }

  if (company.logoData && company.logoMimeType) {
    const image = company.logoMimeType === "image/png" ? await doc.embedPng(company.logoData) : await doc.embedJpg(company.logoData);
    const scale = Math.min(36 / image.height, 140 / image.width);
    page.drawImage(image, { x: LEFT, y: y - image.height * scale + 8, width: image.width * scale, height: image.height * scale });
    y -= image.height * scale + 14;
  }
  const top = y;
  for (const line of wrapText(bold, company.name, 14, 240)) {
    draw(line, LEFT, 14, bold);
    y -= 18;
  }
  if (company.address) {
    for (const line of wrapText(font, company.address, 9, 240)) {
      draw(line, LEFT, 9, font, GRAY);
      y -= 12;
    }
  }
  const after = y;
  y = top;
  for (const line of wrapText(bold, heading, 16, 235)) {
    drawRight(line, RIGHT, 16, bold);
    y -= 19;
  }
  drawRight(sub, RIGHT, 9, font, GRAY);
  y = Math.min(after, y) - 26;

  return {
    doc,
    gap(points: number) {
      y -= points;
    },
    room,
    /** Wrapped text; `small` for notes. */
    text(content: string, o: { bold?: boolean; small?: boolean; gray?: boolean; width?: number; x?: number } = {}) {
      const size = o.small ? 9 : 10;
      for (const line of wrapText(o.bold ? bold : font, content, size, o.width ?? RIGHT - LEFT)) {
        room(size);
        draw(line, o.x ?? LEFT, size, o.bold ? bold : font, o.gray ? GRAY : BLACK);
        y -= size + 4;
      }
    },
    /** Label and value pairs, two columns of them. */
    facts(list: [string, string][], perRow = 2) {
      const width = (RIGHT - LEFT) / perRow;
      for (let i = 0; i < list.length; i += perRow) {
        room(26);
        const row = list.slice(i, i + perRow);
        const values = row.map(([, v]) => wrapText(font, v || "Not filled in", 10, width - 12));
        row.forEach(([label], c) => draw(label, LEFT + c * width, 8, font, GRAY));
        y -= 12;
        const start = y;
        const tall = Math.max(...values.map((v) => v.length));
        values.forEach((lines, c) => {
          y = start;
          for (const l of lines) {
            draw(l, LEFT + c * width, 10, font);
            y -= 12;
          }
        });
        y = start - tall * 12 - 6;
      }
    },
    table(c: Column[]) {
      room(60);
      columns = c;
      titles();
    },
    endTable() {
      columns = [];
    },
    /** One row; the first column wraps. */
    row(cells: string[], o: { bold?: boolean; line?: boolean; gray?: boolean; indent?: number } = {}) {
      const f = o.bold ? bold : font;
      const first = wrapText(f, cells[0], 9.5, columns[0].width - 8 - (o.indent ?? 0));
      room(first.length * 12);
      if (o.line) {
        y += 9;
        rule();
        y -= 13;
      }
      let x = LEFT;
      columns.forEach((c, i) => {
        const value = cells[i] ?? "";
        if (i > 0 && value) {
          if (c.right) drawRight(value, x + c.width, 9.5, f, o.gray ? GRAY : BLACK);
          else draw(wrapText(f, value, 9.5, c.width - 8)[0], x, 9.5, f, o.gray ? GRAY : BLACK);
        }
        x += c.width;
      });
      for (const line of first) {
        draw(line, LEFT + (o.indent ?? 0), 9.5, f, o.gray ? GRAY : BLACK);
        y -= 12;
      }
      y -= 3;
    },
    /** A picture (a signature) with a line under it and a caption. */
    image(image: PDFImage, height: number, caption: string) {
      room(height + 30);
      const scale = Math.min(height / image.height, 220 / image.width);
      page.drawImage(image, { x: LEFT, y: y - image.height * scale, width: image.width * scale, height: image.height * scale });
      y -= height + 4;
      page.drawLine({ start: { x: LEFT, y }, end: { x: LEFT + 220, y }, thickness: 0.5, color: GRAY });
      y -= 12;
      draw(caption, LEFT, 9, font, GRAY);
      y -= 16;
    },
    async save(): Promise<Uint8Array> {
      const pages = doc.getPages();
      if (pages.length > 1) {
        pages.forEach((p, i) => {
          page = p;
          y = 36;
          drawRight(`Page ${i + 1} of ${pages.length}`, RIGHT, 9, font, GRAY);
        });
      }
      return doc.save();
    },
  };
}
