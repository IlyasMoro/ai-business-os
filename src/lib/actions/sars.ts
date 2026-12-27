"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { bankMatchBlocker } from "@/lib/bank-data";
import { lockedWhere } from "@/lib/branches";
import { booksLocked } from "@/lib/fraud-guard";
import { parseMoney } from "@/lib/protection";
import { sealSecret } from "@/lib/secret-box";
import { birthFromId, payParts, validIdNumber, validPaye, validSdl, validTaxNumber, validUif } from "@/lib/sars";

const PAGE = "/dashboard/payroll/sars";
const why = (to: string, message: string): never => redirect(`${to}${to.includes("?") ? "&" : "?"}why=${encodeURIComponent(message)}`);
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().replace(/\s+/g, " ").slice(0, max) || null;
/** Numbers are often typed with spaces or slashes in them. */
const code = (f: FormData, k: string, max: number) => (text(f, k, 60) ?? "").replace(/[\s/.-]/g, "").toUpperCase().slice(0, max) || null;
const day = (raw: string | null) => (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(Date.parse(raw)) ? new Date(raw) : null);

export type TaxFormState = { message: string } | undefined;

const address = (f: FormData) => ({ street: text(f, "street", 60), suburb: text(f, "suburb", 40), city: text(f, "city", 40), postalCode: code(f, "postalCode", 10) });

/** Half filled in is fine, a wrong number is not: SARS refuses the whole file. */
export async function saveEmployerTax(_state: TaxFormState, f: FormData): Promise<TaxFormState> {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const data = { ...address(f), payeNumber: code(f, "payeNumber", 10), sdlNumber: code(f, "sdlNumber", 10), uifNumber: code(f, "uifNumber", 10), paysSdl: f.get("paysSdl") === "on", sicCode: code(f, "sicCode", 5), contactFirst: text(f, "contactFirst", 50), contactLast: text(f, "contactLast", 50), phone: text(f, "phone", 20), email: text(f, "email", 70) };
  if (data.payeNumber && !validPaye(data.payeNumber)) return { message: "This PAYE number doesn't pass SARS's check. It starts with a 7 and has 10 digits. Compare it with your SARS letter." };
  if (data.sdlNumber && !validSdl(data.sdlNumber)) return { message: "This SDL number doesn't pass SARS's check. It starts with an L, then 9 digits." };
  if (data.uifNumber && !validUif(data.uifNumber)) return { message: "This UIF number doesn't pass SARS's check. It starts with a U, then 9 digits. The number of the Department of Labour is a different one." };
  if (data.paysSdl && !data.sdlNumber) return { message: "You ticked that you pay SDL, so fill in the SDL number too." };
  await db.employerTaxInfo.upsert({ where: { companyId }, create: { ...data, companyId }, update: data });
  revalidatePath(PAGE);
  redirect(`${PAGE}?saved=company`);
}

export async function saveEmployeeTax(employeeId: string, _state: TaxFormState, f: FormData): Promise<TaxFormState> {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const employee = await db.employee.findFirst({ where: { id: employeeId, companyId, ...(await lockedWhere()) }, select: { id: true } });
  if (!employee) return { message: "This employee no longer exists." };
  const [idNumber, passportNumber, bankAccount] = [code(f, "idNumber", 13), code(f, "passportNumber", 18), code(f, "bankAccount", 16)];
  const [taxNumber, country, bankBranch] = [code(f, "taxNumber", 10), code(f, "passportCountry", 3), code(f, "bankBranch", 6)];
  const typed = day(text(f, "birthDate", 10));
  const bankType = Number(f.get("bankType")) || 0;
  if (idNumber && !validIdNumber(idNumber)) return { message: "This id number is not right. A South African id has 13 digits that check each other, so look for a typing mistake." };
  if (taxNumber && !validTaxNumber(taxNumber)) return { message: "This tax number doesn't pass SARS's check. It has 10 digits." };
  if (country && !/^[A-Z]{3}$/.test(country)) return { message: "Write the passport's country as 3 letters, for example ZWE or CPV." };
  if (bankAccount && !/^\d+$/.test(bankAccount)) return { message: "The account number has digits only." };
  if (bankBranch && !/^\d{6}$/.test(bankBranch)) return { message: "The branch code has 6 digits." };
  if (idNumber && typed && birthFromId(idNumber)?.getTime() !== typed.getTime()) return { message: "The date of birth is not the one in the id number." };
  if (![0, 1, 2, 3].includes(bankType)) return { message: "Choose the kind of bank account." };

  // The three secret numbers only change when something new was typed; "remove" empties one.
  const secret = (name: string, value: string | null) => (value ? { [name]: sealSecret(value) } : f.get(`remove_${name}`) === "on" ? { [name]: null } : {});
  const data = { ...address(f), firstNames: text(f, "firstNames", 90), surname: text(f, "surname", 120), taxNumber, passportCountry: country, birthDate: typed ?? (idNumber ? birthFromId(idNumber) : null), phone: text(f, "phone", 20), bankType, bankBranch, ...secret("idNumber", idNumber), ...secret("passportNumber", passportNumber), ...secret("bankAccount", bankAccount) };
  await db.employeeTaxInfo.upsert({ where: { employeeId }, create: { ...data, employeeId }, update: data });
  revalidatePath(PAGE);
  revalidatePath(`/dashboard/hr/${employeeId}`);
  redirect(f.get("next") === "sars" ? `${PAGE}?saved=employee` : `/dashboard/hr/${employeeId}`);
}

const expenseId = (companyId: string, month: string) => `sars-${month}-${companyId}`;

/** Records what went to SARS for a month. Accounting already has the gross
 * wages, with the staff's own PAYE and UIF inside, so only the employer's
 * part is a new cost there. */
export async function paySars(month: string, formData: FormData) {
  const { companyId, userId } = await requireRole(["OWNER", "ADMIN"]);
  const back = `${PAGE}?pay=${month}`;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) redirect(PAGE);
  const [amount, paidAt] = [parseMoney(formData.get("amount")), day(text(formData, "paidAt", 10))];
  if (amount === null || amount <= 0) return why(back, "Enter the amount you paid.");
  if (!paidAt || paidAt.getTime() > Date.now() + 86_400_000) return why(back, "Enter the day you paid. It can't be in the future.");
  const locked = await booksLocked(companyId, paidAt);
  if (locked) return why(back, locked);
  const start = new Date(`${month}-01T00:00:00Z`);
  const items = await db.payrollItem.findMany({ where: { payrollRun: { companyId, status: "PAID", periodEnd: { gte: start, lt: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)) } } }, select: { grossPay: true, deductions: true, paye: true, uif: true } });
  if (items.length === 0) return why(PAGE, "There is no paid payroll in that month.");
  const withheld = items.reduce((s, i) => s + payParts(i).paye + payParts(i).uif, 0);
  const extra = Math.round((amount - withheld) * 100) / 100;
  const total = Math.round(amount * 100) / 100;
  const made = await db.$transaction(async (tx) => {
    const { count } = await tx.sarsPayment.createMany({ data: [{ companyId, month, amount: total, paidAt, reference: text(formData, "reference", 60), userId }], skipDuplicates: true });
    if (count > 0 && extra > 0) await tx.transaction.create({ data: { id: expenseId(companyId, month), type: "EXPENSE", category: "Employer UIF and SDL", amount: extra, date: paidAt, description: `SARS payment for ${month}, the employer's part`, companyId } });
    return count > 0;
  });
  if (!made) return why(PAGE, "The payment for that month was already recorded.");
  revalidatePath(PAGE);
  revalidatePath("/dashboard/accounting", "layout");
  redirect(`${PAGE}?saved=payment`);
}

export async function removeSarsPayment(id: string) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const p = await db.sarsPayment.findFirst({ where: { id, companyId } });
  if (!p) redirect(PAGE);
  const stop = (await bankMatchBlocker(companyId, "SARS_PAYMENT", id)) ?? (await booksLocked(companyId, p.paidAt));
  if (stop) return why(PAGE, stop);
  await db.$transaction([db.sarsPayment.deleteMany({ where: { id, companyId } }), db.transaction.deleteMany({ where: { id: expenseId(companyId, p.month), companyId } })]);
  revalidatePath(PAGE);
  revalidatePath("/dashboard/accounting", "layout");
  redirect(PAGE);
}
