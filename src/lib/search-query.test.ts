import { describe, expect, it } from "vitest";
import { editDistance, looksLikeQuestion, nearly, parseSearch, rank } from "./search-query";

const now = new Date(2026, 11, 23, 15);

describe("parseSearch", () => {
  it("reads a status and a kind", () => {
    expect(parseSearch("overdue invoices", now)).toMatchObject({ kinds: ["Invoice"], filter: "overdue", words: [] });
    expect(parseSearch("Unpaid Salt River", now)).toMatchObject({ kinds: ["Invoice"], filter: "unpaid", words: ["salt", "river"] });
    expect(parseSearch("open tickets", now)).toMatchObject({ kinds: ["Ticket"], filter: "open" });
    expect(parseSearch("low stock", now)).toMatchObject({ kinds: ["Product"], filter: "low", words: [] });
  });
  it("keeps names that only look like filters", () => {
    expect(parseSearch("low", now)).toMatchObject({ kinds: null, filter: null, words: ["low"] });
    expect(parseSearch("paid customers", now)).toMatchObject({ kinds: ["Customer"], filter: null });
  });
  it("reads dates and amounts", () => {
    const p = parseSearch("orders this week over R5 000".replace("5 000", "5,000"), now);
    expect(p).toMatchObject({ kinds: ["Order"], min: 5000, words: [] });
    expect(p.from).toEqual(new Date(2026, 11, 21));
    expect(parseSearch("invoices under 2k last month", now)).toMatchObject({ max: 2000, from: new Date(2026, 10, 1), to: new Date(2026, 11, 1) });
  });
  it("treats purchase order as one kind", () => {
    expect(parseSearch("draft purchase orders", now)).toMatchObject({ kinds: ["Purchase order"], filter: "draft", words: [] });
  });
  it("leaves plain names alone", () => {
    expect(parseSearch("salt river", now)).toMatchObject({ kinds: null, filter: null, words: ["salt", "river"] });
    expect(parseSearch("INV0009", now)).toMatchObject({ kinds: null, words: ["inv0009"] });
  });
});

describe("typos and ranking", () => {
  it("forgives a slip in longer words only", () => {
    expect(editDistance("invocie", "invoice")).toBe(1);
    expect(nearly("bellvile", "Bellville Lodge")).toBe(true);
    expect(nearly("atlone", "Athlone Community Hall")).toBe(true);
    expect(nearly("cat", "Bat")).toBe(false);
  });
  it("puts exact and leading matches first", () => {
    expect(rank("INV0009", ["inv0009"])).toBeLessThan(rank("Salt River", ["river"]));
    expect(rank("Salt River Catering", ["salt"])).toBeLessThan(rank("Bay Salt Co", ["salt"]));
  });
  it("knows a question", () => {
    expect(looksLikeQuestion("who owes me the most")).toBe(true);
    expect(looksLikeQuestion("is it?")).toBe(true);
    expect(looksLikeQuestion("salt river")).toBe(false);
  });
});
