/* Finds what a bank line belongs to. Pure; the owner or accountant always
   confirms, except for lines that can only be one thing. */

export type Sure = "sure" | "likely" | "maybe";
/** A record that already says money moved: matching only links it. */
export type Recorded = { kind: "INVOICE_PAYMENT" | "BILL_PAYMENT" | "TRANSACTION" | "PAYROLL_RUN" | "PAYROLL_ITEM" | "SARS_PAYMENT"; id: string; amount: number; date: Date; label: string; who: string };
/** Something still to be paid: matching records the payment. */
export type Open = { kind: "INVOICE" | "BILL"; id: string; number: string; reference: string | null; personId: string; who: string; balance: number };
export type Suggestion = { key: string; label: string; sure: Sure; score: number };
export type LineIn = { id: string; date: Date; description: string; amount: number };

const DAY = 86_400_000;
const same = (a: number, b: number) => Math.abs(a - b) < 0.005;
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
const COMMON = new Set(["the", "and", "pty", "ltd", "cc", "sa", "of", "za", "store", "shop", "trading", "enterprises", "services", "group", "south", "africa"]);

/** Whether the bank's text names this person or company: its first telling
 * word, or two of its words. Banks cut names short, so a start is enough. */
export function namesPerson(description: string, who: string): boolean {
  const text = words(description);
  const name = words(who).filter((w) => w.length > 2 && !COMMON.has(w));
  const hit = (w: string) => text.some((t) => t === w || (t.length >= 5 && w.startsWith(t)) || (w.length >= 5 && t.startsWith(w)));
  const hits = name.filter(hit).length;
  return hits >= 2 || (hits === 1 && (name.length === 1 || name[0].length >= 5) && hit(name[0]));
}

/** "INV 12", "inv0012" and "INV0012" are the same invoice. */
export function namesNumber(description: string, number: string | null): boolean {
  if (!number) return false;
  const m = /^([a-z]*)[^a-z0-9]*0*(\d+)$/i.exec(number.trim());
  if (!m) return number.length >= 4 && words(description).join("").includes(words(number).join(""));
  const prefix = m[1] ? `${m[1]}[^a-z0-9]*` : "(?<![\\d])";
  return new RegExp(`${prefix}0*${m[2]}(?!\\d)`, "i").test(description);
}

export function suggest(line: LineIn, recorded: Recorded[], open: Open[]): Suggestion[] {
  const out: Suggestion[] = [];
  const size = Math.abs(line.amount);

  for (const r of recorded) {
    if (!same(r.amount, line.amount)) continue;
    const days = Math.abs(line.date.getTime() - r.date.getTime()) / DAY;
    if (days > 10) continue;
    const named = namesPerson(line.description, r.who) || namesNumber(line.description, /\b[A-Z]{2,}\d+\b/.exec(r.label)?.[0] ?? null);
    const score = 100 - days * 3 + (named ? 30 : 0);
    out.push({ key: `REC:${r.kind}:${r.id}`, label: r.label, score, sure: days <= 5 && named ? "sure" : days <= 5 ? "likely" : "maybe" });
  }

  const mine = open.filter((o) => (line.amount > 0 ? o.kind === "INVOICE" : o.kind === "BILL"));
  const what = (o: Open) => (o.kind === "INVOICE" ? `Payment from ${o.who} for ${o.number}` : `Payment to ${o.who} for ${o.reference ? `${o.reference} (${o.number})` : o.number}`);
  for (const o of mine) {
    const numbered = namesNumber(line.description, o.number) || namesNumber(line.description, o.reference);
    const named = namesPerson(line.description, o.who);
    const exact = same(o.balance, size);
    if (!exact && !(numbered && size < o.balance) && !(named && size < o.balance)) continue;
    const score = (exact ? 60 : 10) + (numbered ? 50 : 0) + (named ? 25 : 0);
    if (score < 35) continue;
    out.push({ key: `${o.kind}:${o.id}`, label: exact ? what(o) : `Part ${what(o).charAt(0).toLowerCase()}${what(o).slice(1)}`, score, sure: exact && numbered ? "sure" : exact && named ? "likely" : "maybe" });
  }

  // One payment for everything somebody owes.
  const people = new Map<string, Open[]>();
  for (const o of mine) people.set(o.personId, [...(people.get(o.personId) ?? []), o]);
  for (const list of people.values()) {
    if (list.length < 2 || !same(list.reduce((s, o) => s + o.balance, 0), size)) continue;
    out.push({
      key: `${list[0].kind}:${list.map((o) => o.id).join(",")}`,
      label: `${list[0].kind === "INVOICE" ? "Payment from" : "Payment to"} ${list[0].who} for all ${list.length} ${list[0].kind === "INVOICE" ? "invoices" : "bills"}`,
      score: 80 + (namesPerson(line.description, list[0].who) ? 25 : 0),
      sure: "likely",
    });
  }

  out.sort((a, b) => b.score - a.score);
  // Two equally good answers means neither is sure.
  if (out.length > 1 && out[0].sure === "sure" && out[1].score >= out[0].score - 5) out[0] = { ...out[0], sure: "likely" };
  return out.slice(0, 4);
}

/** The bank's text without numbers and dates, to recognise the same payee next time. */
export const payeeOf = (description: string) => words(description.replace(/\d+/g, " ")).filter((w) => w.length > 1).slice(0, 3).join(" ");

/** The category given to the same payee before, the most used one. */
export function learnedCategory(description: string, amount: number, past: { description: string; amount: number; category: string }[]): string | null {
  const payee = payeeOf(description);
  if (!payee) return null;
  const votes = new Map<string, number>();
  for (const p of past) if (Math.sign(p.amount) === Math.sign(amount) && payeeOf(p.description) === payee) votes.set(p.category, (votes.get(p.category) ?? 0) + 1);
  return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (/\b(bank|service|monthly|cash|transaction)\b.*\bfees?\b|\bfees?\b.*\bbank\b/i.test(description) && amount < 0 ? "Bank charges" : null);
}
