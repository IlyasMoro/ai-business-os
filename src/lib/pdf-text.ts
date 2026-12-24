import type { PDFFont } from "pdf-lib";

/* Text for PDFs. The built-in PDF fonts only know Western European
   characters and pdf-lib stops with an error on any other, so one emoji in
   a product name would mean no invoice at all. */

/** The text with anything the font can't draw replaced by its plain letter ("ș" becomes "s") or "?". */
export function drawable(font: PDFFont, text: string): string {
  const known = new Set(font.getCharacterSet());
  let out = "";
  for (const char of text.replace(/[\r\n\t]+/g, " ")) {
    if (known.has(char.codePointAt(0)!)) out += char;
    else if (/[\u200d\ufe0f]/.test(char)) continue;
    else {
      const plain = char.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
      out += plain && [...plain].every((c) => known.has(c.codePointAt(0)!)) ? plain : "?";
    }
  }
  return out;
}

/** Whole words on lines no wider than `width`; a word longer than a line is split. */
export function wrapText(font: PDFFont, text: string, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    for (let word of drawable(font, paragraph).split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      while (font.widthOfTextAtSize(word, size) > width) {
        let fit = word.length - 1;
        while (fit > 1 && font.widthOfTextAtSize(word.slice(0, fit), size) > width) fit--;
        lines.push(word.slice(0, fit));
        word = word.slice(fit);
      }
      line = word;
    }
    lines.push(line);
  }
  return lines;
}
