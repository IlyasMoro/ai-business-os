/* Reads a bank statement file: CSV from the South African banks (FNB,
   Standard Bank, Absa, Nedbank, Capitec and most others) or OFX. Pure.
   Every bank names and orders its columns differently, so the columns are
   found by their heading, or by what is in them when there is none. */

import { parseCsv } from "@/lib/customer-import";

export type BankFileLine = { date: string; description: string; amount: number; balance: number | null; hash: string };
export type BankFile = { ok: true; lines: BankFileLine[]; skipped: number } | { ok: false; problem: string };

export const MAX_BANK_BYTES = 5 * 1024 * 1024;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const iso = (y: number, m: number, d: number): string | null => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return y > 1990 && y < 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
};

/** Any way a bank writes a day, as "2026-12-27"; day before month, as here. */
export function readDate(raw: string): string | null {
  const s = raw.trim().replace(/^"|"$/g, "").split(/[T ](?=\d{1,2}:)/)[0].trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s) ?? /^(\d{4})(\d{2})(\d{2})(?:\d{6}.*)?$/.exec(s);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = /^(\d{1,2})[-\s/]?([A-Za-z]{3,9})[-\s/,]*(\d{4})$/.exec(s);
  if (m) {
    const month = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
    return month ? iso(+m[3], month, +m[1]) : null;
  }
  return null;
}

/** "R 1,234.50", "1 234,50", "(80.00)", "80.00-", "150.00Cr" as a number. */
export function readAmount(raw: string): number | null {
  let s = raw.replace(/[\s\u00a0]/g, "").replace(/^(ZAR|R)(?=[-\d(.])/i, "").replace(/^([-+])(?:ZAR|R)/i, "$1");
  if (!/\d/.test(s)) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(s) || /-$/.test(s) || /dr$/i.test(s)) sign = -1;
  s = s.replace(/^\(|\)$/g, "").replace(/-$/, "").replace(/(cr|dr)$/i, "");
  // The last separator is the decimal one when two digits follow it.
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  if (!/^[-+]?\d*\.?\d+$|^[-+]?\d+\.$/.test(s)) return null;
  return Math.round(Number(s) * sign * 100) / 100;
}

const HEADINGS = {
  date: ["date", "transactiondate", "postingdate", "valuedate", "trandate", "processdate"],
  description: ["description", "details", "transactiondescription", "narrative", "particulars", "originaldescription", "statementdescription", "memo"],
  reference: ["reference", "yourreference", "customerreference", "ref"],
  amount: ["amount", "transactionamount", "value", "amountzar", "amountr"],
  moneyIn: ["moneyin", "credit", "credits", "deposit", "deposits", "creditamount"],
  moneyOut: ["moneyout", "debit", "debits", "withdrawal", "withdrawals", "debitamount", "payments"],
  fee: ["fee", "fees"],
  balance: ["balance", "runningbalance", "accountbalance", "closingbalance"],
} as const;
type Column = keyof typeof HEADINGS;
const plain = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

function findHeader(rows: string[][]): { at: number; columns: Partial<Record<Column, number>> } | null {
  for (let at = 0; at < Math.min(rows.length, 25); at++) {
    const cells = rows[at].map(plain);
    const columns: Partial<Record<Column, number>> = {};
    for (const [key, names] of Object.entries(HEADINGS) as [Column, readonly string[]][]) {
      // In the order the names are listed, so "Transaction date" is used only without a plain "Date".
      for (const n of names) {
        const i = cells.indexOf(n);
        if (i >= 0) {
          columns[key] = i;
          break;
        }
      }
    }
    if (columns.date !== undefined && (columns.amount !== undefined || columns.moneyIn !== undefined || columns.moneyOut !== undefined)) return { at, columns };
  }
  return null;
}

/** No heading (Standard Bank): the column of days, the first of amounts with
 * a minus or cents, and the longest text. */
function guessColumns(rows: string[][]): Partial<Record<Column, number>> | null {
  const sample = rows.filter((r) => r.some((c) => readDate(c))).slice(0, 40);
  if (sample.length === 0) return null;
  const width = Math.max(...sample.map((r) => r.length));
  const share = (test: (c: string) => boolean) => Array.from({ length: width }, (_, i) => sample.filter((r) => test(r[i] ?? "")).length / sample.length);
  const dates = share((c) => readDate(c) !== null);
  const date = dates.indexOf(Math.max(...dates));
  const amounts = share((c) => /[.,]\d{1,2}\D*$/.test(c.trim()) && readAmount(c) !== null).map((v, i) => (i === date ? 0 : v));
  const amount = amounts.findIndex((v) => v > 0.8);
  if (dates[date] < 0.8 || amount < 0) return null;
  const letters = Array.from({ length: width }, (_, i) => (i === date || i === amount ? -1 : sample.reduce((s, r) => s + (r[i] ?? "").replace(/[^A-Za-z]/g, "").length, 0)));
  const balance = amounts.findIndex((v, i) => i > amount && v > 0.8);
  return { date, amount, description: letters.indexOf(Math.max(...letters)), ...(balance >= 0 && { balance }) };
}

/** Same day, amount and text twice in one file are two lines; the same line
 * in two files is one. So each gets a number among its twins. */
function withHashes(lines: Omit<BankFileLine, "hash">[]): BankFileLine[] {
  const seen = new Map<string, number>();
  return lines.map((l) => {
    const key = [l.date, l.amount.toFixed(2), l.description.toLowerCase(), l.balance?.toFixed(2) ?? ""].join("|");
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return { ...l, hash: `${key}|${n}` };
  });
}

function readOfx(text: string): BankFile {
  const lines: BankFileLine[] = [];
  let skipped = 0;
  for (const block of text.split(/<STMTTRN>/i).slice(1)) {
    const get = (tag: string) => new RegExp(`<${tag}>([^<\\r\\n]*)`, "i").exec(block)?.[1].trim().replace(/&amp;/g, "&") ?? "";
    const date = readDate(get("DTPOSTED").slice(0, 8));
    const amount = readAmount(get("TRNAMT"));
    if (!date || !amount) {
      skipped++;
      continue;
    }
    const description = [...new Set([get("NAME"), get("MEMO")].filter(Boolean))].join(" ") || get("TRNTYPE") || "No description";
    lines.push({ date, amount, description, balance: null, hash: get("FITID") ? `fit|${get("FITID")}|${date}|${amount.toFixed(2)}` : "" });
  }
  if (lines.length === 0) return { ok: false, problem: "There are no bank lines in this file." };
  const hashed = withHashes(lines);
  return { ok: true, skipped, lines: lines.map((l, i) => (l.hash ? l : hashed[i])) };
}

export function readBankFile(text: string): BankFile {
  if (/^%PDF/.test(text)) return { ok: false, problem: "This is a PDF. Download the statement from your bank as CSV or OFX instead." };
  if (/<OFX>|<STMTTRN>/i.test(text)) return readOfx(text);
  // Some banks put a space before the quote.
  const rows = parseCsv(text.replace(/([,;])[ \t]+"/g, '$1"'));
  if (rows.length === 0) return { ok: false, problem: "This file is empty." };
  const header = findHeader(rows);
  const columns = header?.columns ?? guessColumns(rows);
  if (!columns || columns.date === undefined) return { ok: false, problem: "AIBOS can't find the dates and amounts in this file. Download the statement from your bank as CSV or OFX." };

  const cell = (r: string[], c: Column) => (columns[c] === undefined ? "" : (r[columns[c]!] ?? "").trim());
  const lines: Omit<BankFileLine, "hash">[] = [];
  let skipped = 0;
  for (const r of rows.slice(header ? header.at + 1 : 0)) {
    const date = readDate(cell(r, "date"));
    let amount = columns.amount !== undefined ? readAmount(cell(r, "amount")) : null;
    if (columns.amount === undefined) {
      const [inn, out, fee] = [readAmount(cell(r, "moneyIn")), readAmount(cell(r, "moneyOut")), readAmount(cell(r, "fee"))];
      if (inn !== null || out !== null || fee !== null) amount = Math.round((Math.abs(inn ?? 0) - Math.abs(out ?? 0) - Math.abs(fee ?? 0)) * 100) / 100;
    }
    // Account details above the lines, totals below them, and zero lines.
    if (!date || !amount) {
      if (date || (header && amount)) skipped++;
      continue;
    }
    const description = [cell(r, "description"), cell(r, "reference")].filter(Boolean).join(" ").replace(/\s+/g, " ").slice(0, 300) || "No description";
    lines.push({ date, amount, description, balance: readAmount(cell(r, "balance")) });
  }
  if (lines.length === 0) return { ok: false, problem: "There are no bank lines in this file." };
  return { ok: true, lines: withHashes(lines), skipped };
}

/** The balance before the first line, when the file has balances. Works for
 * files with the newest line on top as well. */
export function balanceBefore(lines: BankFileLine[]): number | null {
  if (lines.length === 0 || lines.some((l) => l.balance === null)) return null;
  const newestFirst = lines[0].date > lines[lines.length - 1].date || (lines.length > 1 && Math.abs(lines[0].balance! - lines[0].amount - lines[1].balance!) < 0.005);
  const first = newestFirst ? lines[lines.length - 1] : lines[0];
  return Math.round((first.balance! - first.amount) * 100) / 100;
}
