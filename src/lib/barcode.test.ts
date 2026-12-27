import { BinaryBitmap, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from "@zxing/library";
import { describe, expect, it } from "vitest";
import { barsFor, code128Bars, findByCode, isEan } from "./barcode";

const p = (over: object) => ({ id: "1", name: "Milk", sku: "MILK-1L", barcode: null as string | null, unit: "EACH", ...over });

/** Paints the bars and reads them with the same reader the phone uses. */
function readBack(bars: string): string {
  const [scale, quiet, height] = [3, 20, 60];
  const width = (bars.length + quiet * 2) * scale;
  const pixels = new Uint8ClampedArray(width * height).fill(255);
  [...bars].forEach((b, i) => {
    if (b === "1") for (let y = 0; y < height; y++) for (let s = 0; s < scale; s++) pixels[y * width + (i + quiet) * scale + s] = 0;
  });
  return new MultiFormatReader().decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(pixels, width, height))), new Map()).getText();
}

describe("finding the product", () => {
  it("by barcode, with or without leading zeros, then by SKU", () => {
    const list = [p({ id: "a", barcode: "6001234567891" }), p({ id: "b", sku: "BRD-01", barcode: "036000291452" })];
    expect(findByCode("6001234567891\n", list)?.product.id).toBe("a");
    expect(findByCode("0036000291452", list)?.product.id).toBe("b");
    expect(findByCode("brd-01", list)?.product.id).toBe("b");
    expect(findByCode("999", list)).toBeNull();
  });
  it("reads the weight on a scale label, only for weighed products", () => {
    expect(findByCode("2100123013507", [p({ barcode: "2100123", unit: "KG" })])).toMatchObject({ quantity: 1.35 });
    expect(findByCode("2100123013507", [p({ barcode: "2100123", unit: "EACH" })])).toBeNull();
  });
  it("knows a real EAN", () => {
    expect([isEan("4006381333931"), isEan("4006381333932"), isEan("036000291452"), isEan("12")]).toEqual([true, false, true, false]);
  });
});

describe("printed labels can be read back", () => {
  it("EAN 13", () => expect(readBack(barsFor(p({ barcode: "4006381333931" }))!.bars)).toBe("4006381333931"));
  it("our own SKU", () => expect(readBack(barsFor(p({}))!.bars)).toBe("MILK-1L"));
  it("not for signs a label can't hold", () => expect(code128Bars("Käse")).toBeNull());
});
