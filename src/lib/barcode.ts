/* Barcodes: finding the product behind a scan, and drawing the bars for
   printed labels. Pure. */

export type Scannable = { id: string; name: string; sku: string; barcode: string | null; unit: string };

/** The last digit of an EAN or UPC number checks the others. */
export function eanCheck(digits: string): number {
  const sum = [...digits].reverse().reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10;
}
export const isEan = (code: string) => /^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code) && eanCheck(code.slice(0, -1)) === Number(code.slice(-1));

export const cleanBarcode = (raw: string) => raw.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 64);

/** The same number with and without leading zeros (UPC and EAN) is one code. */
const same = (a: string, b: string) => a === b || (/^\d{8,14}$/.test(a) && /^\d{8,14}$/.test(b) && a.padStart(14, "0") === b.padStart(14, "0"));

/**
 * The product for a scanned code: its barcode, else its SKU (our own
 * labels). A label from a scale is 13 digits starting with 2: the first 7
 * name the product (saved as its barcode) and the next 5 are the grams.
 */
export function findByCode<T extends Scannable>(raw: string, products: T[]): { product: T; quantity: number } | null {
  const code = cleanBarcode(raw);
  if (!code) return null;
  const direct = products.find((p) => p.barcode && same(p.barcode, code)) ?? products.find((p) => p.sku.toLowerCase() === code.toLowerCase());
  if (direct) return { product: direct, quantity: 1 };
  if (/^2\d{12}$/.test(code)) {
    const product = products.find((p) => p.barcode === code.slice(0, 7) && p.unit !== "EACH");
    const quantity = Number(code.slice(7, 12)) / 1000;
    if (product && quantity > 0) return { product, quantity };
  }
  return null;
}

/* ---------- Drawing ---------- */

const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
const R = L.map((s) => s.replace(/./g, (c) => (c === "1" ? "0" : "1")));
const G = R.map((s) => [...s].reverse().join(""));

/** EAN 13 as ones (bar) and zeros (space). */
export function ean13Bars(code: string): string {
  const parity = PARITY[Number(code[0])];
  const left = [...code.slice(1, 7)].map((d, i) => (parity[i] === "L" ? L : G)[Number(d)]).join("");
  const right = [...code.slice(7)].map((d) => R[Number(d)]).join("");
  return `101${left}01010${right}101`;
}

// Code 128, widths of bar, space, bar... for each of its 107 symbols.
const C128 =
  "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112".split(" ");

/** Code 128 (set B) for any plain text up to 40 characters, or null. */
export function code128Bars(text: string): string | null {
  if (!/^[\x20-\x7e]{1,40}$/.test(text)) return null;
  const values = [...text].map((c) => c.charCodeAt(0) - 32);
  const check = values.reduce((s, v, i) => s + v * (i + 1), 104) % 103;
  return [104, ...values, check, 106].map((v) => [...C128[v]].map((w, i) => (i % 2 === 0 ? "1" : "0").repeat(Number(w))).join("")).join("");
}

/** The bars to print for a product: its own code, else its SKU. */
export function barsFor(p: { sku: string; barcode: string | null }): { bars: string; text: string } | null {
  const code = p.barcode;
  if (code && /^\d{12,13}$/.test(code) && isEan(code)) {
    const ean = code.padStart(13, "0");
    return { bars: ean13Bars(ean), text: ean };
  }
  const text = code || p.sku;
  const bars = code128Bars(text);
  return bars ? { bars, text } : null;
}
