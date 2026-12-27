import "server-only";
import { db } from "@/lib/db";
import { openSecret } from "@/lib/secret-box";
import { buildCertificates, emp201, taxYearOf, taxYearRange, type Employer, type Person } from "@/lib/sars";

/* Loads what SARS wants to know. The company comes from the session of the
   caller; secrets are opened here and never leave the server unmasked. */

export async function sarsEmployer(companyId: string): Promise<{ employer: Employer; paysSdl: boolean }> {
  const c = await db.company.findUniqueOrThrow({ where: { id: companyId }, select: { name: true, employerTaxInfo: true } });
  const t = c.employerTaxInfo;
  return {
    paysSdl: t?.paysSdl ?? false,
    employer: { name: c.name, payeNumber: t?.payeNumber ?? null, sdlNumber: t?.paysSdl ? (t.sdlNumber ?? null) : null, uifNumber: t?.uifNumber ?? null, sicCode: t?.sicCode ?? null, contactFirst: t?.contactFirst ?? null, contactLast: t?.contactLast ?? null, phone: t?.phone ?? null, email: t?.email ?? null, street: t?.street ?? null, suburb: t?.suburb ?? null, city: t?.city ?? null, postalCode: t?.postalCode ?? null },
  };
}

/** Everything paid, by the last day of each run. */
async function paidItems(companyId: string, range?: { from: Date; to: Date }) {
  const items = await db.payrollItem.findMany({
    where: { payrollRun: { companyId, status: "PAID", ...(range && { periodEnd: { gte: range.from, lte: range.to } }) } },
    select: { grossPay: true, deductions: true, paye: true, uif: true, employeeId: true, payrollRun: { select: { periodStart: true, periodEnd: true } } },
  });
  return items.map(({ payrollRun: r, ...i }) => ({ ...i, from: r.periodStart, to: r.periodEnd, month: r.periodEnd.toISOString().slice(0, 7) }));
}

export async function monthlyFigures(companyId: string, paysSdl: boolean) {
  const [items, payments] = await Promise.all([paidItems(companyId), db.sarsPayment.findMany({ where: { companyId } })]);
  const paid = new Map(payments.map((p) => [p.month, p]));
  return emp201(items, paysSdl).map((m) => ({ ...m, payment: paid.get(m.month) ?? null }));
}

export async function sarsYears(companyId: string): Promise<number[]> {
  const runs = await db.payrollRun.findMany({ where: { companyId, status: "PAID" }, select: { periodEnd: true } });
  return [...new Set(runs.map((r) => taxYearOf(r.periodEnd)))].sort((a, b) => b - a);
}

export async function certificates(companyId: string, year: number, interim: boolean) {
  const { employer, paysSdl } = await sarsEmployer(companyId);
  const items = await paidItems(companyId, taxYearRange(year));
  const staff = await db.employee.findMany({ where: { companyId, id: { in: [...new Set(items.map((i) => i.employeeId))] } }, select: { id: true, name: true, hireDate: true, status: true, taxInfo: true } });
  const plain = (v: string | null | undefined) => (v ? openSecret(v) : null);
  const people: Person[] = staff.map(({ id, name, taxInfo: t }) => ({
    employeeId: id,
    name,
    firstNames: t?.firstNames ?? null,
    surname: t?.surname ?? null,
    idNumber: plain(t?.idNumber),
    passportNumber: plain(t?.passportNumber),
    passportCountry: t?.passportCountry ?? null,
    birthDate: t?.birthDate ?? null,
    taxNumber: t?.taxNumber ?? null,
    phone: t?.phone ?? null,
    street: t?.street ?? null,
    suburb: t?.suburb ?? null,
    city: t?.city ?? null,
    postalCode: t?.postalCode ?? null,
    bankType: t?.bankType ?? 0,
    bankAccount: plain(t?.bankAccount),
    bankBranch: t?.bankBranch ?? null,
  }));
  const list = buildCertificates({ year, interim, paye: employer.payeNumber ?? "", paysSdl, people, items, hired: new Map(staff.map((s) => [s.id, s.hireDate])) });
  return { employer, list, gone: new Set(staff.filter((s) => s.status === "TERMINATED").map((s) => s.id)) };
}
