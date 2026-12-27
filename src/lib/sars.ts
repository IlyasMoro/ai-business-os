/* What SARS wants to know about pay: the monthly EMP201 figures and the
   yearly IRP5 and IT3(a) certificates with their import file for e@syFile.
   Pure. The file follows SARS's own rules: Business Requirements
   Specification, PAYE Employer Reconciliation, version 25.3.0 (2026/27),
   sars.gov.za, Types of Tax, Pay As You Earn. */

import { taxYearFor } from "@/lib/payroll-tax";

const cents = (n: number) => Math.round(n * 100) / 100;

export type PayItem = { grossPay: number; deductions: number; paye: number | null; uif: number | null };

/** The deductions split into PAYE, UIF and the rest. Runs from before the
 * parts were kept apart get UIF at the normal 1% and the rest as PAYE. */
export function payParts(i: PayItem, uifCeiling = 17_712): { paye: number; uif: number; other: number; guessed: boolean } {
  if (i.paye !== null || i.uif !== null) {
    const [paye, uif] = [i.paye ?? 0, i.uif ?? 0];
    return { paye, uif, other: cents(Math.max(0, i.deductions - paye - uif)), guessed: false };
  }
  const normal = cents(Math.min(i.grossPay, uifCeiling) * 0.01);
  const uif = i.deductions >= normal ? normal : 0;
  return { paye: cents(i.deductions - uif), uif, other: 0, guessed: true };
}

/** The employer pays the same UIF again, and SDL at 1% when registered for it. */
export const employerParts = (gross: number, uif: number, paysSdl: boolean) => ({ uif, sdl: paysSdl ? cents(gross * 0.01) : 0 });

export type MonthFigures = { month: string; people: number; gross: number; paye: number; uif: number; sdl: number; total: number; guessed: boolean };

/** One EMP201 per month, by the last day of each paid run. */
export function emp201(items: (PayItem & { month: string; employeeId: string })[], paysSdl: boolean): MonthFigures[] {
  const months = new Map<string, MonthFigures & { who: Set<string> }>();
  for (const i of items) {
    const m = months.get(i.month) ?? { month: i.month, people: 0, gross: 0, paye: 0, uif: 0, sdl: 0, total: 0, guessed: false, who: new Set<string>() };
    const p = payParts(i);
    const e = employerParts(i.grossPay, p.uif, paysSdl);
    m.gross = cents(m.gross + i.grossPay);
    m.paye = cents(m.paye + p.paye);
    m.uif = cents(m.uif + p.uif + e.uif);
    m.sdl = cents(m.sdl + e.sdl);
    m.total = cents(m.paye + m.uif + m.sdl);
    m.guessed ||= p.guessed;
    m.who.add(i.employeeId);
    m.people = m.who.size;
    months.set(i.month, m);
  }
  return [...months.values()].map(({ who: _who, ...m }) => m).sort((a, b) => b.month.localeCompare(a.month));
}

/** The 7th of the next month, or the Friday before when that is a weekend. */
export function emp201Due(month: string): Date {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m, 7));
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1);
  return d;
}

/* ---------- Number checks ---------- */

/** The modulus 10 test SARS uses. PAYE, SDL and UIF numbers are tested with
 * their first character read as a 4. */
export function modulus10(digits: string): boolean {
  if (!/^\d{10}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let d = Number(digits[i]);
    if (i % 2 === 0) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return (10 - (sum % 10)) % 10 === Number(digits[9]);
}
export const validPaye = (n: string) => /^7\d{9}$/.test(n) && modulus10(`4${n.slice(1)}`);
export const validSdl = (n: string) => /^L\d{9}$/.test(n) && modulus10(`4${n.slice(1)}`);
export const validUif = (n: string) => /^U\d{9}$/.test(n) && modulus10(`4${n.slice(1)}`);
export const validTaxNumber = (n: string) => /^[0-3]\d{9}$/.test(n) && !/^0+$/.test(n) && modulus10(n);

export function validIdNumber(id: string): boolean {
  if (!/^\d{13}$/.test(id)) return false;
  const odd = [0, 2, 4, 6, 8, 10].reduce((s, i) => s + Number(id[i]), 0);
  const even = String(Number([1, 3, 5, 7, 9, 11].map((i) => id[i]).join("")) * 2);
  const total = odd + [...even].reduce((s, d) => s + Number(d), 0);
  return (10 - (total % 10)) % 10 === Number(id[12]) && birthFromId(id) !== null;
}

/** The birthday inside an id number; two digits mean the past, never the future. */
export function birthFromId(id: string, now = new Date()): Date | null {
  const [yy, m, d] = [Number(id.slice(0, 2)), Number(id.slice(2, 4)), Number(id.slice(4, 6))];
  const century = 2000 + yy > now.getUTCFullYear() - 14 ? 1900 : 2000;
  const t = new Date(Date.UTC(century + yy, m - 1, d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t : null;
}

/* ---------- Certificates ---------- */

export type Employer = { name: string; payeNumber: string | null; sdlNumber: string | null; uifNumber: string | null; sicCode: string | null; contactFirst: string | null; contactLast: string | null; phone: string | null; email: string | null; street: string | null; suburb: string | null; city: string | null; postalCode: string | null };
export type Person = {
  employeeId: string;
  name: string;
  firstNames: string | null;
  surname: string | null;
  idNumber: string | null;
  passportNumber: string | null;
  passportCountry: string | null;
  birthDate: Date | null;
  taxNumber: string | null;
  phone: string | null;
  street: string | null;
  suburb: string | null;
  city: string | null;
  postalCode: string | null;
  bankType: number;
  bankAccount: string | null;
  bankBranch: string | null;
};
export type Certificate = { person: Person; kind: "IRP5" | "IT3(a)"; number: string; from: Date; to: Date; periodsInYear: number; periodsWorked: number; gross: number; paye: number; uif: number; sdl: number };

/** The tax year is named after the year it ends in: March 2026 to February 2027 is 2027. */
export function taxYearRange(year: number): { from: Date; to: Date } {
  return { from: new Date(Date.UTC(year - 1, 2, 1)), to: new Date(Date.UTC(year, 2, 0)) };
}
export const taxYearOf = (d: Date) => d.getUTCFullYear() + (d.getUTCMonth() >= 2 ? 1 : 0);

/** Thirty characters: PAYE number, year, 02 for the final one or 08 for
 * August, then a part of our own from the employee's id, so it stays the
 * same however many people come and go. */
export function certificateNumber(paye: string, year: number, month: "02" | "08", employeeId: string): string {
  return `${paye.padStart(10, "0")}${year}${month}${employeeId.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(-14).padStart(14, "0")}`;
}

/** Adds up a year's pay per person into certificates, in a fixed order. */
export function buildCertificates(o: { year: number; interim: boolean; paye: string; paysSdl: boolean; people: Person[]; items: (PayItem & { employeeId: string; from: Date; to: Date })[]; hired: Map<string, Date> }): Certificate[] {
  const range = taxYearRange(o.year);
  const end = o.interim ? new Date(Date.UTC(o.year - 1, 8, 0)) : range.to;
  const out: Certificate[] = [];
  [...o.people]
    .sort((a, b) => a.employeeId.localeCompare(b.employeeId))
    .forEach((person) => {
      const mine = o.items.filter((x) => x.employeeId === person.employeeId && x.to >= range.from && x.to <= end);
      if (mine.length === 0) return;
      let [gross, paye, uif, sdl] = [0, 0, 0, 0];
      for (const x of mine) {
        const p = payParts(x);
        const e = employerParts(x.grossPay, p.uif, o.paysSdl);
        gross += x.grossPay;
        paye += p.paye;
        uif += p.uif + e.uif;
        sdl += e.sdl;
      }
      const months = new Set(mine.map((x) => x.to.toISOString().slice(0, 7))).size;
      const hired = o.hired.get(person.employeeId);
      const start = hired && hired > range.from && hired <= end ? hired : range.from;
      const last = new Date(Math.max(...mine.map((x) => x.to.getTime())));
      out.push({
        person,
        kind: paye > 0 ? "IRP5" : "IT3(a)",
        number: certificateNumber(o.paye, o.year, o.interim ? "08" : "02", person.employeeId),
        from: start,
        to: last > end ? end : last,
        periodsInYear: 12,
        periodsWorked: Math.min(12, months),
        gross: cents(gross),
        paye: cents(paye),
        uif: cents(uif),
        sdl: cents(sdl),
      });
    });
  return out;
}

const blank = (v: string | null) => !v || !v.trim();

/** What is missing before SARS would accept the employer's part. */
export function employerProblems(e: Employer): string[] {
  const out: string[] = [];
  if (!e.payeNumber || !validPaye(e.payeNumber)) out.push("a valid PAYE number (starts with 7)");
  if (e.sdlNumber && !validSdl(e.sdlNumber)) out.push("a valid SDL number (starts with L)");
  if (e.uifNumber && !validUif(e.uifNumber)) out.push("a valid UIF number (starts with U)");
  for (const n of [e.sdlNumber, e.uifNumber]) if (n && e.payeNumber && n.slice(1) !== e.payeNumber.slice(1)) out.push(`the same last 9 digits in ${n} as in the PAYE number`);
  if (!e.sicCode || !/^\d{5}$/.test(e.sicCode)) out.push("the 5 digit industry code (SIC7)");
  if (blank(e.contactFirst) || blank(e.contactLast)) out.push("a contact person");
  if (!e.phone || phone(e.phone).length < 10) out.push("a phone number");
  if (blank(e.street) || (blank(e.suburb) && blank(e.city)) || !/^(?!0000)\d{4}$/.test(e.postalCode ?? "")) out.push("the full address with postal code");
  return out;
}

export function personProblems(c: Certificate): string[] {
  const p = c.person;
  const out: string[] = [];
  if (blank(p.surname) || blank(p.firstNames)) out.push("first names and surname");
  if (!p.idNumber && blank(p.passportNumber)) out.push("id or passport number");
  if (p.idNumber && !validIdNumber(p.idNumber)) out.push("a valid id number");
  if (!p.idNumber && !blank(p.passportNumber) && !/^[A-Z]{3}$/.test(p.passportCountry ?? "")) out.push("passport country");
  if (!p.birthDate && !(p.idNumber && birthFromId(p.idNumber))) out.push("date of birth");
  if (p.taxNumber ? !validTaxNumber(p.taxNumber) : c.kind === "IRP5") out.push("a valid tax number");
  if (blank(p.street) || (blank(p.suburb) && blank(p.city)) || !/^(?!0000)\d{4}$/.test(p.postalCode ?? "")) out.push("home address");
  if (p.bankType > 0 && (!/^\d{1,16}$/.test(p.bankAccount ?? "") || !/^\d{6}$/.test(p.bankBranch ?? ""))) out.push("bank account and 6 digit branch code");
  return out;
}

/* ---------- The import file ---------- */

const phone = (v: string) => v.replace(/^\+27/, "0").replace(/^\+/, "00").replace(/\D/g, "");
const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
/** Plain letters only: "João" goes as "Joao". SARS allows no commas, pipes or quotes inside a value, and no space in front. */
const clean = (v: string, max: number) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'").replace(/[",|\r\n]/g, " ").replace(/[^\x20-\x7e]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();

type Field = [code: number, value: string | number, kind: "text" | "number"];
const T = (code: number, value: string, max = 90): Field[] => (value.trim() ? [[code, clean(value, max), "text"]] : []);
const N = (code: number, value: string | number): Field[] => [[code, value, "number"]];
const record = (fields: Field[]) => [...fields.flatMap(([c, v, k]) => [c, k === "text" ? `"${v}"` : v]), 9999].join(",");

/** The e@syFile import file: the employer, one line per certificate, the totals. */
export function sarsFile(o: { employer: Employer; year: number; interim: boolean; certificates: Certificate[]; live: boolean }): string {
  const e = o.employer;
  const period = o.interim ? `${o.year - 1}08` : `${o.year}02`;
  // SARS's transaction year is the year of the assessment, also for August.
  const header: Field[] = [
    ...T(2010, e.name, 90),
    ...T(2015, o.live ? "LIVE" : "TEST"),
    ...N(2020, e.payeNumber ?? ""),
    ...T(2022, e.sdlNumber ?? ""),
    ...T(2024, e.uifNumber ?? ""),
    ...T(2025, e.contactFirst ?? "", 50),
    ...T(2036, e.contactLast ?? "", 50),
    ...T(2026, phone(e.phone ?? ""), 15),
    ...T(2027, e.email ?? "", 70),
    ...T(2028, "AIBOS"),
    ...T(2029, "AIBOS Payroll"),
    ...N(2030, o.year),
    ...N(2031, period),
    ...T(2082, e.sicCode ?? ""),
    ...T(2037, "N"),
    ...T(2064, e.street ?? "", 26),
    ...T(2065, e.suburb ?? "", 33),
    ...T(2066, e.city ?? "", 21),
    ...T(2080, e.postalCode ?? ""),
    ...T(2081, "ZA"),
  ];
  const lines: Field[][] = o.certificates.map((c) => certificateFields(c, e, o.year));
  const all = [header, ...lines];
  const codeSum = all.reduce((s, r) => s + r.reduce((x, [code]) => x + code, 0) + 9999, 0);
  const moneySum = lines.reduce((s, r) => s + r.filter(([code]) => code >= 3601 && code <= 4149).reduce((x, [, v]) => x + Number(v), 0), 0);
  const trailer: Field[] = [...N(6010, all.length), ...N(6020, codeSum), ...N(6030, moneySum.toFixed(2))];
  return [...all, trailer].map(record).join("\r\n") + "\r\n";
}

function certificateFields(c: Certificate, e: Employer, year: number): Field[] {
  const p = c.person;
  const names = (p.firstNames ?? "").trim().split(/\s+/).slice(0, 2);
  const id = p.idNumber;
  const birth = p.birthDate ?? (id ? birthFromId(id) : null);
  const banked = p.bankType > 0;
  const rand = Math.floor(c.gross);
  const irp5 = c.kind === "IRP5";
  return [
    ...T(3010, c.number),
    ...T(3015, c.kind),
    ...T(3020, id || p.passportNumber ? "A" : "B"),
    ...N(3025, year),
    ...T(3030, p.surname ?? "", 120),
    ...T(3040, names.join(" "), 90),
    ...T(3050, names.map((n) => n[0] ?? "").join("").replace(/[^A-Za-z]/g, "").toUpperCase(), 5),
    ...(id ? N(3060, id) : [...T(3070, p.passportNumber ?? "", 18), ...T(3075, p.passportCountry ?? "", 3)]),
    ...(birth ? N(3080, ymd(birth)) : []),
    ...(p.taxNumber ? N(3100, p.taxNumber) : []),
    ...T(3136, phone(e.phone ?? ""), 15),
    ...(p.phone && phone(p.phone).length >= 10 ? T(3138, phone(p.phone), 15) : []),
    ...T(3147, e.street ?? "", 26),
    ...T(3148, e.suburb ?? "", 33),
    ...T(3149, e.city ?? "", 21),
    ...T(3150, e.postalCode ?? "", 10),
    ...T(3151, "ZA"),
    ...N(3170, ymd(c.from)),
    ...N(3180, ymd(c.to)),
    ...(irp5 ? T(3195, "N") : []),
    ...N(3200, c.periodsInYear.toFixed(4)),
    ...N(3210, c.periodsWorked.toFixed(4)),
    ...(irp5 ? T(3220, "N") : []),
    ...T(3214, p.street ?? "", 26),
    ...T(3215, p.suburb ?? "", 33),
    ...T(3216, p.city ?? "", 21),
    ...T(3217, p.postalCode ?? "", 10),
    ...T(3285, "ZA"),
    ...N(3288, 1),
    ...T(3279, "N"),
    ...T(3263, e.sicCode ?? ""),
    ...N(3240, p.bankType),
    ...(banked ? [...N(3241, p.bankAccount ?? ""), ...N(3242, p.bankBranch ?? ""), ...T(3245, `${names.join(" ")} ${p.surname ?? ""}`, 49), ...N(3246, 1)] : []),
    ...N(3601, rand),
    ...N(3699, rand),
    ...(irp5 ? N(4102, c.paye.toFixed(2)) : []),
    ...(e.uifNumber ? N(4141, c.uif.toFixed(2)) : []),
    ...(e.sdlNumber ? N(4142, c.sdl.toFixed(2)) : []),
    ...N(4149, cents(c.paye + (e.uifNumber ? c.uif : 0) + (e.sdlNumber ? c.sdl : 0)).toFixed(2)),
    // Earns less than the tax threshold, the usual reason no PAYE came off.
    ...(irp5 ? [] : N(4150, "02")),
  ];
}

/** Whether SARS's rates for this pay date are known to AIBOS. */
export const ratesKnown = (day: Date) => taxYearFor(day.toISOString().slice(0, 10)) !== null;
