import { describe, expect, it } from "vitest";
import { balanceBefore, readAmount, readBankFile, readDate } from "./bank-file";
import { learnedCategory, namesNumber, namesPerson, suggest, type Open, type Recorded } from "./bank-match";

const read = (text: string) => {
  const f = readBankFile(text);
  if (!f.ok) throw new Error(f.problem);
  return f;
};

describe("bank files", () => {
  it("read every way banks write days and amounts", () => {
    expect(["2026/12/01", "20261201", "01/12/2026", "1 Dec 2026", "01Dec2026", "2026-12-01 14:22", "01 December 2026"].map(readDate)).toEqual(Array(7).fill("2026-12-01"));
    expect(["31/02/2026", "hello", "", "12/2026"].map(readDate)).toEqual([null, null, null, null]);
    expect(["1,234.50", "R 1 234.50", "1.234,50", "-80.00", "(80.00)", "80.00-", "-R80", "150.00Cr", "150.00Dr", "abc", ""].map(readAmount)).toEqual([1234.5, 1234.5, 1234.5, -80, -80, -80, -80, 150, -150, null, null]);
  });
  it("read FNB, with account details on top", () => {
    const f = read('"ACCOUNT TRANSACTION HISTORY"\n\nName:, SYNMART\nAccount:, 62000000000, [Business]\nBalance:, 900.00, 900.00\n\nDate, Amount, Balance, Description\n2026/12/02, -100.00, 900.00, "FUEL PURCHASE ENGEN"\n2026/12/01, 1000.00, 1000.00, "INV0004 ANNA"\n');
    expect(f.lines).toMatchObject([{ date: "2026-12-02", amount: -100, description: "FUEL PURCHASE ENGEN", balance: 900 }, { amount: 1000 }]);
    expect(balanceBefore(f.lines)).toBe(0);
  });
  it("read Standard Bank, which has no headings", () => {
    const f = read("ALL,0,OPEN,0.00,OPEN BALANCE,,0,0\nHIST,20261201,,1500.00,CREDIT TRANSFER,ANNA SMITH,1,0\nHIST,20261203,##,-57.50,FEE: SERVICE,MONTHLY,1,0\n");
    expect(f.lines.map((l) => [l.date, l.amount])).toEqual([["2026-12-01", 1500], ["2026-12-03", -57.5]]);
  });
  it("read Capitec, with money in, money out and fees apart", () => {
    const f = read("Nr,Account,Posting Date,Transaction Date,Description,Original Description,Parent Category,Category,Money In,Money Out,Fee,Balance\n1,1234,2026-12-01,2026-11-30,Checkers,CHECKERS,Food,Groceries,,-250.00,-1.50,748.50\n2,1234,2026-12-02,2026-12-02,Anna,ANNA,Income,Other,100.00,,,848.50\n");
    expect(f.lines.map((l) => l.amount)).toEqual([-251.5, 100]);
    expect(balanceBefore(f.lines)).toBe(1000);
  });
  it("read Nedbank dates and semicolons", () => {
    expect(read("Date;Description;Amount;Balance\n01Dec2026;RENT;-8 000,00;2 000,00\n").lines).toMatchObject([{ date: "2026-12-01", amount: -8000, balance: 2000 }]);
  });
  it("read OFX", () => {
    const f = read("<OFX><STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261201120000<TRNAMT>99.90<FITID>A1<NAME>BEN &amp; CO</STMTTRN></OFX>");
    expect(f.lines).toMatchObject([{ date: "2026-12-01", amount: 99.9, description: "BEN & CO", hash: "fit|A1|2026-12-01|99.90" }]);
  });
  it("keep two equal lines apart, and know a line seen before", () => {
    const line = "Date,Amount,Description\n2026/12/01,-10,COFFEE\n";
    const twice = read(`${line}2026/12/01,-10,COFFEE\n`).lines.map((l) => l.hash);
    expect(new Set(twice).size).toBe(2);
    expect(read(line).lines[0].hash).toBe(twice[0]);
  });
  it("say what is wrong with other files", () => {
    expect(readBankFile("%PDF-1.7")).toMatchObject({ ok: false, problem: expect.stringMatching("PDF") });
    expect(readBankFile("name,email\na,b")).toMatchObject({ ok: false });
    expect(readBankFile("")).toMatchObject({ ok: false });
  });
});

const line = (amount: number, description: string, day = "2026-12-10") => ({ id: "l", amount, description, date: new Date(day) });
const inv = (over: Partial<Open> = {}): Open => ({ kind: "INVOICE", id: "i1", number: "INV0012", reference: null, personId: "a", who: "Anna Smith Catering", balance: 500, ...over });
const paid = (over: Partial<Recorded> = {}): Recorded => ({ kind: "INVOICE_PAYMENT", id: "p1", amount: 500, date: new Date("2026-12-09"), label: "Anna Smith paid INV0012", who: "Anna Smith Catering", ...over });

describe("matching", () => {
  it("knows names and numbers the way banks write them", () => {
    expect(namesNumber("PAYMENT INV 12 THANKS", "INV0012")).toBe(true);
    expect(namesNumber("INV0120", "INV0012")).toBe(false);
    expect(namesPerson("CREDIT TRANSFER ANNA SMITH", "Anna Smith Catering (Pty) Ltd")).toBe(true);
    expect(namesPerson("MAKRO WOODMEAD", "Makro")).toBe(true);
    expect(namesPerson("THE STORE", "The Coffee Store")).toBe(false);
  });
  it("is sure when the number and the amount agree", () => {
    expect(suggest(line(500, "INV0012 ANNA"), [], [inv()])[0]).toMatchObject({ key: "INVOICE:i1", sure: "sure" });
    expect(suggest(line(500, "DEPOSIT"), [], [inv()])[0]).toMatchObject({ sure: "maybe" });
    expect(suggest(line(200, "ANNA SMITH"), [], [inv()])[0].label).toMatch(/^Part payment/);
    expect(suggest(line(700, "ANNA SMITH"), [], [inv()])).toEqual([]);
  });
  it("finds a payment that is already recorded, before recording it twice", () => {
    const [first] = suggest(line(500, "ANNA SMITH INV12"), [paid()], []);
    expect(first).toMatchObject({ key: "REC:INVOICE_PAYMENT:p1", sure: "sure" });
    expect(suggest(line(500, "ANNA", "2026-12-30"), [paid()], [])).toEqual([]);
    expect(suggest(line(-500, "ANNA"), [paid()], [])).toEqual([]);
  });
  it("is not sure between two equal answers", () => {
    expect(suggest(line(500, "ANNA SMITH"), [paid(), paid({ id: "p2" })], [])[0].sure).toBe("likely");
  });
  it("sees one payment for several bills", () => {
    const bills = [inv({ kind: "BILL", id: "b1", who: "Makro", balance: 100 }), inv({ kind: "BILL", id: "b2", who: "Makro", balance: 250 })];
    expect(suggest(line(-350, "MAKRO"), [], bills)[0]).toMatchObject({ key: "BILL:b1,b2" });
  });
  it("learns the category of a payee", () => {
    const past = [{ description: "ENGEN CAPE 0042", amount: -300, category: "Fuel" }];
    expect(learnedCategory("ENGEN CAPE 1190", -450, past)).toBe("Fuel");
    expect(learnedCategory("ENGEN CAPE 1190", 450, past)).toBeNull();
    expect(learnedCategory("MONTHLY SERVICE FEE", -99, [])).toBe("Bank charges");
  });
});
